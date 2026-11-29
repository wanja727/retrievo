package app.retrievo.learning;

import app.retrievo.common.ServiceDates;
import app.retrievo.grading.AnswerGrader;
import app.retrievo.grading.AnswerGrader.Grade;
import app.retrievo.grading.AnswerGrader.GradingFailedException;
import app.retrievo.learning.CoreQuestionProgresses.Core;
import app.retrievo.learning.ExplanationAnswers.Method;
import app.retrievo.learning.ExplanationAnswers.NewAnswer;
import app.retrievo.learning.ExplanationAnswers.PointView;
import app.retrievo.learning.ExplanationAnswers.Saved;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * 핵심 질문에 사용자가 직접 답한 것을 채점하고 기록한다 (ADR-027).
 *
 * <ul>
 *   <li>글이나 음성으로 답하면 모델이 포인트마다 들어 있는지를 판정한다. 머릿속으로 답했으면 포인트를 스스로 체크한다
 *   <li>모든 포인트가 들어 있어야 통과다
 *   <li>그 질문의 복습이 오늘 예정되어 있으면 일정에 반영하고, 아니면 연습으로 기록만 한다.
 *       같은 날 다시 답한 것은 연습이다 (첫 답으로 일정이 이미 내일 이후로 옮겨졌다)
 *   <li>모델을 부르는 동안에는 DB 트랜잭션을 잡지 않는다. 몇 초가 걸리는 호출이 커넥션을 붙들지 않게 한다
 *   <li>모델을 부를 수 없으면 503, 하루 한도를 넘으면 429를 준다. 화면은 스스로 체크하기로 넘어간다
 * </ul>
 */
@Service
class ExplanationService {

    private static final Logger log = LoggerFactory.getLogger(ExplanationService.class);

    private final CoreQuestionProgresses progresses;
    private final ExplanationAnswers answers;
    private final AnswerGrader grader;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final String model;
    private final int dailyLimit;

    ExplanationService(CoreQuestionProgresses progresses, ExplanationAnswers answers, AnswerGrader grader,
            TransactionTemplate transaction, Clock clock,
            @Value("${retrievo.grading.model}") String model,
            @Value("${retrievo.grading.daily-limit}") int dailyLimit) {
        this.progresses = progresses;
        this.answers = answers;
        this.grader = grader;
        this.transaction = transaction;
        this.clock = clock;
        this.model = model;
        this.dailyLimit = dailyLimit;
    }

    /**
     * 설명 답의 결과. 포인트와 모범 답은 답을 낸 뒤에야 받는다.
     * lessonKey, anchor: 빠진 포인트가 있을 때 다시 읽을 레슨과 그 질문의 구간 id.
     * review: 이 답이 복습으로 일정에 반영되었으면 그 뒤의 일정, 연습이면 null.
     * record: 이 답으로 레슨의 기억 기록(가장 높이 도달한 단계)이 늘었으면 전과 후, 아니면 null (ADR-025)
     */
    public record Result(long id, boolean passed, String method, List<PointView> points, String modelAnswer,
            String lessonKey, String lessonTitle, String anchor, ReviewNext review, SubmissionResult.RecordUp record) {
    }

    /** 스스로 체크할 때 보는 포인트와 모범 답 */
    public record AnswerKey(List<String> points, String modelAnswer) {
    }

    AnswerKey answerKey(long userId, long coreQuestionId) {
        Core core = explainable(userId, coreQuestionId);
        return new AnswerKey(core.points(), core.answer());
    }

    Result submit(long userId, ExplanationRequest request) {
        Optional<Saved> existing = answers.find(userId, request.clientSubmissionId());
        if (existing.isPresent()) {
            return toResult(existing.get(), null, null);
        }
        Core core = explainable(userId, request.coreQuestionId());
        Instant now = clock.instant();
        LocalDate today = ServiceDates.of(now);

        NewAnswer answer = request.selfChecks() != null
                ? selfChecked(userId, core, request, today, now)
                : graded(userId, core, request, today, now);

        try {
            return transaction.execute(status -> {
                // 답 기록을 먼저 넣는다. 같은 제출이 동시에 오면 여기서 유니크 제약에 걸려 일정을 두 번 바꾸지 않는다
                long id = answers.insert(answer);
                int bestBefore = progresses.lessonBestStage(userId, core.lessonId());
                ReviewNext review = progresses.lockDue(userId, core.id(), today)
                        .map(scheduled -> ReviewNext.of(progresses.recordCheck(userId, core.id(), scheduled,
                                answer.passed(), CoreQuestionSchedule.Kind.EXPLAIN, null, id, today, now)))
                        .orElse(null);
                int bestAfter = progresses.lessonBestStage(userId, core.lessonId());
                return toResult(new Saved(id, core.id(), answer.method(), answer.points(), answer.passed()), review,
                        bestAfter > bestBefore ? new SubmissionResult.RecordUp(bestBefore, bestAfter) : null);
            });
        } catch (DataIntegrityViolationException e) {
            return answers.find(userId, request.clientSubmissionId()).map(saved -> toResult(saved, null, null))
                    .orElseThrow(() -> e);
        }
    }

    /** 설명으로 확인할 수 있는 질문: 포인트가 있고, 사용자가 이미 배운 질문 */
    private Core explainable(long userId, long coreQuestionId) {
        Core core = progresses.find(coreQuestionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "없는 핵심 질문이다"));
        if (!core.hasPoints()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "아직 설명으로 확인할 수 없는 질문이다");
        }
        if (!progresses.learned(userId, coreQuestionId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "아직 배우지 않은 질문은 레슨에서 먼저 배운다");
        }
        return core;
    }

    private NewAnswer selfChecked(long userId, Core core, ExplanationRequest request, LocalDate today, Instant now) {
        List<Boolean> checks = request.selfChecks();
        if (checks.size() != core.points().size() || checks.contains(null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "포인트마다 하나씩 체크한다");
        }
        List<PointView> points = new ArrayList<>();
        for (int i = 0; i < checks.size(); i++) {
            points.add(new PointView(core.points().get(i), checks.get(i), ""));
        }
        return new NewAnswer(userId, core.id(), request.clientSubmissionId(), Method.SELF, null, points,
                !checks.contains(false), null, null, null, null, today, now);
    }

    private NewAnswer graded(long userId, Core core, ExplanationRequest request, LocalDate today, Instant now) {
        String text = request.answer() == null ? "" : request.answer().strip();
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "답을 적거나 포인트를 스스로 체크한다");
        }
        if (text.length() > AnswerGrader.MAX_ANSWER_LENGTH) {
            text = text.substring(0, AnswerGrader.MAX_ANSWER_LENGTH);
        }
        if (answers.gradedToday(userId, today) >= dailyLimit) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "오늘 채점할 수 있는 횟수를 넘었다");
        }
        Grade grade;
        try {
            grade = grader.grade(core.text(), core.points(), text);
        } catch (GradingFailedException e) {
            log.warn("채점하지 못했다 (질문 {}): {}", core.id(), e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "지금은 채점할 수 없다");
        }
        List<PointView> points = new ArrayList<>();
        for (int i = 0; i < core.points().size(); i++) {
            AnswerGrader.PointResult result = grade.results().get(i);
            points.add(new PointView(core.points().get(i), result.included(), result.comment()));
        }
        return new NewAnswer(userId, core.id(), request.clientSubmissionId(), Method.AI, text, points,
                grade.passed(), model, grade.usage().inputTokens(), grade.usage().outputTokens(),
                grade.usage().millis(), today, now);
    }

    /** 이미 기록된 답을 다시 돌려줄 때는 review가 null이다 (일정이 바뀐 것은 처음 한 번뿐이다) */
    private Result toResult(Saved saved, ReviewNext review, SubmissionResult.RecordUp record) {
        Core core = progresses.find(saved.coreQuestionId()).orElse(null);
        return new Result(saved.id(), saved.passed(), saved.method().name(), saved.points(),
                core == null ? null : core.answer(), core == null ? null : core.lessonKey(),
                core == null ? null : core.lessonTitle(), core == null ? null : core.key(), review, record);
    }

    /** 설명 답 제출. answer(글)와 selfChecks(스스로 체크) 가운데 하나만 보낸다 */
    public record ExplanationRequest(
            @jakarta.validation.constraints.NotNull UUID clientSubmissionId,
            @jakarta.validation.constraints.NotNull Long coreQuestionId,
            String answer,
            List<Boolean> selfChecks) {
    }
}

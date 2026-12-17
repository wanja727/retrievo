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
import app.retrievo.plan.Plans;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * 핵심 질문에 사용자가 직접 답한 것을 채점하고 기록한다 (ADR-027).
 *
 * <ul>
 *   <li>빈칸 문장의 빈칸에 낱말을 적으면 정해 둔 답과 같은지를 본다 ({@link Blanks}). 매일 복습의 확인이 이 방식이다.
 *       첫 힌트(초성)까지는 보고 맞혀도 통과다. 그보다 더 본 줄과, 졸업 확인에서 힌트를 본 줄은 놓친 것이다 (2026-12-14)
 *   <li>글이나 음성으로 답하면 모델이 포인트마다 들어 있는지를 판정한다. 머릿속으로 답했으면 포인트를 스스로 체크한다.
 *       면접 대비 연습과, 빈칸 문장이 없는 질문의 복습이 이 방식이다
 *   <li>모든 포인트(빈칸은 모든 줄)가 들어 있어야 통과다
 *   <li>면접 대비 연습으로 낸 답(practice)은 복습이 오늘 예정되어 있어도 일정에 반영하지 않는다
 *   <li>그 질문의 복습이 오늘 예정되어 있으면 일정에 반영하고, 아니면 연습으로 기록만 한다.
 *       같은 날 다시 답한 것은 연습이다 (첫 답으로 일정이 이미 내일 이후로 옮겨졌다)
 *   <li>모델을 부르는 동안에는 DB 트랜잭션을 잡지 않는다. 몇 초가 걸리는 호출이 커넥션을 붙들지 않게 한다
 *   <li>모델을 부를 수 없으면 503, 하루 한도를 넘으면 429를 준다. 화면은 스스로 체크하기로 넘어간다
 *   <li>판정은 채점한 그대로다. 학습자가 판정을 바로잡던 기능("맞게 말했어요", "같은 뜻으로 적었어요")은 뺐다 (2026-12-18).
 *       채점이 이상하면 의견으로 받아 포인트 문장과 받아 줄 답을 고친다 (feedback). 기록을 담던 표도 지웠다 (V24)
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
    private final Plans plans;
    private final GradingIncidents incidents;
    private final ObjectMapper json;
    private final JdbcClient jdbc;

    ExplanationService(CoreQuestionProgresses progresses, ExplanationAnswers answers,
            AnswerGrader grader, TransactionTemplate transaction, Clock clock,
            @Value("${retrievo.grading.model}") String model, Plans plans, GradingIncidents incidents,
            ObjectMapper json, JdbcClient jdbc) {
        this.jdbc = jdbc;
        this.json = json;
        this.progresses = progresses;
        this.answers = answers;
        this.grader = grader;
        this.transaction = transaction;
        this.clock = clock;
        this.model = model;
        this.plans = plans;
        this.incidents = incidents;
    }

    /**
     * 설명 답의 결과. 포인트와 모범 답은 답을 낸 뒤에야 받는다.
     * points: 채점한 그대로의 판정. passed: 모든 포인트가 들어 있는지.
     * lessonKey, anchor: 빠진 포인트가 있을 때 다시 읽을 레슨과 그 질문의 구간 id.
     * review: 이 답이 복습으로 일정에 반영되었으면 그 뒤의 일정, 연습이면 null.
     * record: 이 답으로 레슨의 기억 기록(가장 높이 도달한 단계)이 늘었으면 전과 후, 아니면 null (ADR-025)
     */
    public record Result(long id, boolean passed, String method, List<PointView> points,
            String modelAnswer, String lessonKey, String lessonTitle, String anchor, ReviewNext review,
            SubmissionResult.RecordUp record) {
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

        NewAnswer answer = request.blankInputs() != null
                ? blanked(userId, core, request, today, now)
                : request.selfChecks() != null
                        ? selfChecked(userId, core, request, today, now)
                        : graded(userId, core, request, today, now);
        boolean practice = Boolean.TRUE.equals(request.practice());

        try {
            return transaction.execute(status -> {
                // 답 기록을 먼저 넣는다. 같은 제출이 동시에 오면 여기서 유니크 제약에 걸려 일정을 두 번 바꾸지 않는다
                long id = answers.insert(answer);
                // 요금제 범위는 explainable에서 이미 확인했다
                int bestBefore = progresses.lessonBestStage(userId, core.lessonId());
                ReviewNext review = (practice ? Optional.<CoreQuestionProgresses.Scheduled>empty()
                        : progresses.lockDue(userId, core.id(), today, ReviewScope.ALL))
                        .map(scheduled -> ReviewNext.of(progresses.recordCheck(userId, core.id(), scheduled,
                                answer.passed(), CoreQuestionSchedule.Kind.EXPLAIN, null, id, today, now)))
                        .orElse(null);
                int bestAfter = progresses.lessonBestStage(userId, core.lessonId());
                return toResult(new Saved(id, core.id(), answer.method(), answer.answerText(), answer.points(),
                        answer.passed()), review, recordUp(bestBefore, bestAfter));
            });
        } catch (DataIntegrityViolationException e) {
            return answers.find(userId, request.clientSubmissionId())
                    .map(saved -> toResult(saved, null, null))
                    .orElseThrow(() -> e);
        }
    }

    private static SubmissionResult.RecordUp recordUp(int bestBefore, int bestAfter) {
        return bestAfter > bestBefore ? new SubmissionResult.RecordUp(bestBefore, bestAfter) : null;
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
        if (!progresses.inScope(coreQuestionId, ReviewScope.of(plans.access(userId)))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "유료 요금제에서 복습하는 질문이다");
        }
        return core;
    }

    /** 빈칸에 적은 것. inputs는 줄마다 빈칸에 적은 말, hints는 줄마다 본 힌트 단계(0이면 보지 않음) */
    record BlankAnswer(List<List<String>> inputs, List<Integer> hints) {
    }

    /**
     * 줄마다 모든 빈칸을 맞혔는지, 본 힌트가 그 단계에서 봐도 되는 만큼인지 본다 ({@link CoreQuestionSchedule#freeHints}).
     * 단계는 지금의 일정에서 읽는다: 졸업 확인을 앞둔 질문만 힌트 없이 맞혀야 한다. 적은 말과 힌트는 그대로 남긴다
     */
    private NewAnswer blanked(long userId, Core core, ExplanationRequest request, LocalDate today, Instant now) {
        int freeHints = CoreQuestionSchedule.freeHints(progresses.current(userId, core.id()).next().stage());
        BlankJudged judged = judgeBlanks(core, request, freeHints);
        String text;
        try {
            text = json.writeValueAsString(new BlankAnswer(judged.typed(), request.blankHints()));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        return new NewAnswer(userId, core.id(), request.clientSubmissionId(), Method.BLANK, text, judged.points(),
                passed(judged.points()), null, null, null, null, today, now);
    }

    /** 빈칸에 적은 말(다듬은 것)과 줄마다의 판정 */
    private record BlankJudged(List<List<String>> typed, List<PointView> points) {
    }

    private static BlankJudged judgeBlanks(Core core, ExplanationRequest request, int freeHints) {
        if (!core.hasBlanks()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "빈칸 문장이 없는 질문이다");
        }
        List<String> lines = core.blanks();
        List<List<String>> inputs = request.blankInputs();
        List<Integer> hints = request.blankHints();
        if (inputs.size() != lines.size() || inputs.contains(null) || hints == null || hints.size() != lines.size()
                || hints.contains(null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "줄마다 적은 답과 힌트를 하나씩 보낸다");
        }
        List<List<String>> typed = new ArrayList<>();
        List<PointView> points = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            List<String> row = inputs.get(i).stream().map(v -> clip(v == null ? "" : v.strip())).toList();
            if (row.size() != Blanks.answers(lines.get(i)).size()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "빈칸마다 답을 하나씩 보낸다");
            }
            typed.add(row);
            points.add(new PointView(lines.get(i), hints.get(i) <= freeHints && Blanks.lineRight(lines.get(i), row), ""));
        }
        return new BlankJudged(typed, points);
    }

    private static boolean passed(List<PointView> points) {
        return points.stream().allMatch(PointView::included);
    }

    /** 빈칸 하나에 적는 말은 낱말 하나다. 길게 온 것은 잘라 남긴다 */
    private static String clip(String input) {
        return input.length() > 100 ? input.substring(0, 100) : input;
    }

    private NewAnswer selfChecked(long userId, Core core, ExplanationRequest request, LocalDate today, Instant now) {
        List<PointView> points = selfPoints(core, request);
        return new NewAnswer(userId, core.id(), request.clientSubmissionId(), Method.SELF, null, points,
                passed(points), null, null, null, null, today, now);
    }

    private static List<PointView> selfPoints(Core core, ExplanationRequest request) {
        List<Boolean> checks = request.selfChecks();
        if (checks.size() != core.points().size() || checks.contains(null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "포인트마다 하나씩 체크한다");
        }
        List<PointView> points = new ArrayList<>();
        for (int i = 0; i < checks.size(); i++) {
            points.add(new PointView(core.points().get(i), checks.get(i), ""));
        }
        return points;
    }

    /**
     * 관리자의 콘텐츠 미리보기 ({@link ContentPreviewController}). 학습자의 제출과 같은 판정을 하되 아무것도 남기지 않는다:
     * 답, 복습 일정, 채점 사고 기록 어디에도 쓰지 않고, 배웠는지와 요금제와 하루 한도도 보지 않는다. 꺼진 질문도 본다.
     * 빈칸의 힌트는 첫 복습의 기준으로 본다 (첫 힌트까지는 통과). 글로 낸 답은 채점 모델을 실제로 부른다.
     * 그 비용이 운영 지표에서 빠지지 않게, 쓴 토큰만 preview_grading에 남긴다 (답의 글과 판정은 남기지 않는다)
     */
    Result preview(long adminId, ExplanationRequest request) {
        Core core = progresses.findAny(request.coreQuestionId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "없는 질문이다"));
        Method method;
        List<PointView> points;
        if (request.blankInputs() != null) {
            method = Method.BLANK;
            points = judgeBlanks(core, request, CoreQuestionSchedule.freeHints(1)).points();
        } else if (!core.hasPoints()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "포인트를 적지 않은 질문이다");
        } else if (request.selfChecks() != null) {
            method = Method.SELF;
            points = selfPoints(core, request);
        } else {
            method = Method.AI;
            String text = request.answer() == null ? "" : request.answer().strip();
            if (text.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "답을 적거나 포인트를 스스로 체크한다");
            }
            if (text.length() > AnswerGrader.MAX_ANSWER_LENGTH) {
                text = text.substring(0, AnswerGrader.MAX_ANSWER_LENGTH);
            }
            Grade grade;
            try {
                grade = grader.grade(core.text(), core.points(), text);
            } catch (GradingFailedException e) {
                log.warn("미리보기에서 채점하지 못했다 (질문 {}): {}", core.id(), e.getMessage());
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "지금은 채점할 수 없다");
            }
            Instant now = clock.instant();
            jdbc.sql("""
                            insert into preview_grading
                                (user_id, core_question_id, model, input_tokens, output_tokens, millis, service_date,
                                 created_at)
                            values (?, ?, ?, ?, ?, ?, ?, ?)
                            """)
                    .params(adminId, core.id(), model, grade.usage().inputTokens(), grade.usage().outputTokens(),
                            grade.usage().millis(), ServiceDates.of(now), java.sql.Timestamp.from(now))
                    .update();
            points = new ArrayList<>();
            for (int i = 0; i < core.points().size(); i++) {
                AnswerGrader.PointResult result = grade.results().get(i);
                points.add(new PointView(core.points().get(i), result.included(), result.comment()));
            }
        }
        return new Result(0, passed(points), method.name(), points, core.answer(), core.lessonKey(),
                core.lessonTitle(), core.key(), null, null);
    }

    private NewAnswer graded(long userId, Core core, ExplanationRequest request, LocalDate today, Instant now) {
        String text = request.answer() == null ? "" : request.answer().strip();
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "답을 적거나 포인트를 스스로 체크한다");
        }
        if (text.length() > AnswerGrader.MAX_ANSWER_LENGTH) {
            text = text.substring(0, AnswerGrader.MAX_ANSWER_LENGTH);
        }
        if (answers.gradedToday(userId, today) >= plans.access(userId).dailyGrading()) {
            record(() -> incidents.limited(userId, core.id(), today, now));
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "오늘 채점할 수 있는 횟수를 넘었다");
        }
        Grade grade;
        try {
            grade = grader.grade(core.text(), core.points(), text);
        } catch (GradingFailedException e) {
            log.warn("채점하지 못했다 (질문 {}): {}", core.id(), e.getMessage());
            record(() -> incidents.failed(userId, core.id(), e.getMessage(), today, now));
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

    /** 채점하지 못한 답을 남긴다. 남기다 실패해도 사용자에게는 원래 응답(503, 429)을 준다 */
    private void record(Runnable incident) {
        try {
            incident.run();
        } catch (RuntimeException e) {
            log.warn("채점하지 못한 답을 남기지 못했다: {}", e.getMessage());
        }
    }

    /** 이미 기록된 답을 다시 돌려줄 때는 review가 null이다 (일정이 바뀐 것은 처음 한 번뿐이다) */
    private Result toResult(Saved saved, ReviewNext review, SubmissionResult.RecordUp record) {
        Core core = progresses.find(saved.coreQuestionId()).orElse(null);
        return new Result(saved.id(), saved.passed(), saved.method().name(), saved.points(),
                core == null ? null : core.answer(), core == null ? null : core.lessonKey(),
                core == null ? null : core.lessonTitle(), core == null ? null : core.key(), review, record);
    }

    /**
     * 직접 답한 것의 제출. answer(글), selfChecks(스스로 체크), blankInputs(빈칸에 적은 말) 가운데 하나만 보낸다.
     * blankInputs는 줄마다 빈칸에 적은 말이고, 그때 blankHints(줄마다 본 힌트 단계, 0이면 보지 않음)를 함께 보낸다.
     * practice: 면접 대비 연습이다. 복습이 오늘 예정된 질문이어도 일정에 반영하지 않는다
     */
    public record ExplanationRequest(
            @jakarta.validation.constraints.NotNull UUID clientSubmissionId,
            @jakarta.validation.constraints.NotNull Long coreQuestionId,
            String answer,
            List<Boolean> selfChecks,
            List<List<String>> blankInputs,
            List<Integer> blankHints,
            Boolean practice) {
    }
}

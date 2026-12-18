package app.retrievo.learning;

import app.retrievo.common.ServiceDates;
import app.retrievo.content.QuestionCatalog;
import app.retrievo.content.QuestionCatalog.GradableQuestion;
import app.retrievo.plan.Plans;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * 답안 제출 (가장 중요한 쓰기 경로). 한 트랜잭션 안에서 채점 → 제출 기록 → 개념 진행 상태 갱신.
 * 레슨 답은 배운 날 기준(판정 문제 모두 정답)을 세고, 지연 확인 답은 단계를 올리거나 내린다. 연습 답은 기록만 한다.
 * 핵심 질문의 복습(REVIEW)은 그 질문의 일정을 바꾼다 (ADR-027, {@link CoreQuestionSchedule})
 * (ADR-017, ADR-021, {@link ReviewSchedule}).
 * 기억 기록(가장 높이 도달한 단계)이 늘었으면 결과에 함께 준다 (ADR-025). 연속 학습은 저장하지 않고 답을 낸 날에서 센다.
 */
@Service
class SubmissionService {

    private final AnswerSubmissionRepository submissions;
    private final QuestionCatalog catalog;
    private final ConceptProgresses progresses;
    private final CoreQuestionProgresses coreProgresses;
    private final Plans plans;
    private final Clock clock;

    SubmissionService(AnswerSubmissionRepository submissions, QuestionCatalog catalog,
            ConceptProgresses progresses, CoreQuestionProgresses coreProgresses, Plans plans, Clock clock) {
        this.plans = plans;
        this.coreProgresses = coreProgresses;
        this.submissions = submissions;
        this.catalog = catalog;
        this.progresses = progresses;
        this.clock = clock;
    }

    @Transactional
    public SubmissionResult submit(long userId, SubmitRequest request) {
        Optional<AnswerSubmission> existing =
                submissions.findByUserIdAndClientSubmissionId(userId, request.clientSubmissionId());
        if (existing.isPresent()) {
            return toResult(existing.get(), userId);
        }

        GradableQuestion question = catalog.findGradable(request.questionVersionId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "풀 수 있는 문제가 아니다"));
        String selected = Grading.normalize(question, request.selected());
        boolean correct = selected.equals(question.answer());

        Instant now = clock.instant();
        LocalDate today = ServiceDates.of(now);
        SubmissionMode mode = request.modeOrDefault();
        // 핵심 질문의 복습도 며칠 뒤에 다시 꺼내 본 답이라 지연 확인으로 기록한다 (최근 기억률이 이 표시로 센다)
        boolean delayedCheck = mode == SubmissionMode.DELAYED_CHECK || mode == SubmissionMode.REVIEW;
        // 지연 확인 답은 그날의 측정이라 늘 첫 시도. 연습은 첫 시도가 아니다. 레슨은 이 문제를 처음 푼 답일 때만
        boolean firstAttempt = switch (mode) {
            case DELAYED_CHECK, REVIEW -> true;
            case PRACTICE -> false;
            case LESSON -> !progresses.answeredBefore(userId, question.versionId());
        };

        // 제출 기록을 먼저 넣는다. 같은 제출이 동시에 오면 여기서 유니크 제약에 걸려 뒤의 작업을 하지 않는다
        AnswerSubmission submission = submissions.saveAndFlush(new AnswerSubmission(
                userId, question.versionId(), request.clientSubmissionId(), selected,
                correct, delayedCheck, firstAttempt, today, now));

        int bestBefore = progresses.bestStage(userId, question.conceptId());
        ReviewNext review = null;
        if (mode == SubmissionMode.REVIEW) {
            if (question.coreQuestionId() == null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "핵심 질문에 묶이지 않은 문제는 복습에 쓸 수 없다");
            }
            CoreQuestionProgresses.Scheduled scheduled = coreProgresses
                    .lockDue(userId, question.coreQuestionId(), today, ReviewScope.of(plans.access(userId)))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                            "이 질문은 오늘 복습이 예정되어 있지 않다"));
            review = ReviewNext.of(coreProgresses.recordCheck(userId, question.coreQuestionId(), scheduled, correct,
                    CoreQuestionSchedule.Kind.PROBLEM, submission.getId(), null, today, now));
        } else if (mode == SubmissionMode.PRACTICE) {
            // 연습은 기록만 한다. 배운 적 없는 개념은 연습할 수 없다 (레슨에서 배운다).
            // 레슨을 다 끝내지 않았어도 배운 핵심 질문의 문제는 풀 수 있다: 복습이 이미 잡혀 있어 적용 문제로 나온다
            boolean learned = progresses.learned(userId, question.conceptId())
                    || (question.coreQuestionId() != null && coreProgresses.learned(userId, question.coreQuestionId()));
            if (!learned) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "아직 배우는 중인 개념은 레슨에서 푼다");
            }
        } else if (delayedCheck) {
            ConceptProgresses.Scheduled scheduled = progresses.lockDue(userId, question.conceptId(), today)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                            "이 개념은 오늘 지연 확인이 예정되어 있지 않다"));
            ReviewSchedule.Next next = ReviewSchedule.afterCheck(scheduled.stage(), correct, today);
            progresses.recordCheck(userId, question.conceptId(), scheduled, next, correct, question.versionId(), now);
        } else {
            progresses.recordLessonAnswer(userId, question.conceptId(), correct, today, now);
            // 핵심 질문의 일정은 질문마다 따로 시작한다. 그 질문의 배운 날 문제를 맞히면 다음 날 첫 복습을 잡는다
            // 요금제 범위 밖 레슨은 당일 문제만 풀고 복습 일정은 잡지 않는다
            if (correct && question.lessonDay() && question.coreQuestionId() != null
                    && coreProgresses.inScope(question.coreQuestionId(), ReviewScope.of(plans.access(userId)))) {
                coreProgresses.learn(userId, question.coreQuestionId(), today, now);
            }
        }

        int bestAfter = progresses.bestStage(userId, question.conceptId());
        SubmissionResult.RecordUp record =
                bestAfter > bestBefore ? new SubmissionResult.RecordUp(bestBefore, bestAfter) : null;
        return toResult(submission, question, record, progresses.retrievals(userId), review);
    }

    @Transactional(readOnly = true)
    public Optional<SubmissionResult> findExisting(long userId, UUID clientSubmissionId) {
        return submissions.findByUserIdAndClientSubmissionId(userId, clientSubmissionId)
                .map(s -> toResult(s, userId));
    }

    /** 이미 기록된 제출의 결과. 기억 기록이 는 것은 처음 한 번뿐이라 record는 null이다 */
    private SubmissionResult toResult(AnswerSubmission submission, long userId) {
        GradableQuestion question = catalog.findAnswered(submission.getQuestionVersionId()).orElseThrow();
        return toResult(submission, question, null, progresses.retrievals(userId), null);
    }

    private static SubmissionResult toResult(AnswerSubmission submission, GradableQuestion question,
            SubmissionResult.RecordUp record, int retrievals, ReviewNext review) {
        return new SubmissionResult(
                submission.getId(),
                submission.isCorrect(),
                submission.getSelected(),
                question.answer(),
                question.explanation(),
                question.sourceUrl(),
                submission.isDelayedCheck(),
                record,
                retrievals,
                review);
    }
}

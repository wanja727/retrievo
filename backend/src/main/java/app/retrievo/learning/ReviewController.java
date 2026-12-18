package app.retrievo.learning;

import app.retrievo.auth.CurrentUser;
import app.retrievo.common.ServiceDates;
import app.retrievo.content.LessonQueryService;
import app.retrievo.content.LessonQueryService.ReviewProblem;
import app.retrievo.content.QuestionView;
import app.retrievo.learning.CoreQuestionProgresses.Core;
import app.retrievo.learning.CoreQuestionProgresses.Due;
import app.retrievo.learning.CoreQuestionSchedule.Kind;
import app.retrievo.learning.ExplanationService.AnswerKey;
import app.retrievo.learning.ExplanationService.ExplanationRequest;
import app.retrievo.plan.Plans;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 핵심 질문 단위의 복습 (ADR-027). 개념 단위의 지연 확인({@link DelayedCheckController})을 대신한다.
 * 화면이 옮겨 갈 때까지는 둘 다 열어 둔다.
 */
@RestController
public class ReviewController {

    private final CoreQuestionProgresses progresses;
    private final LessonQueryService lessons;
    private final ExplanationService explanations;
    private final Plans plans;
    private final StudyPace pace;
    private final Clock clock;

    ReviewController(CoreQuestionProgresses progresses, LessonQueryService lessons, ExplanationService explanations,
            Plans plans, StudyPace pace, Clock clock) {
        this.plans = plans;
        this.pace = pace;
        this.progresses = progresses;
        this.lessons = lessons;
        this.explanations = explanations;
        this.clock = clock;
    }

    /**
     * 오늘 복습할 핵심 질문 하나.
     * kind: PROBLEM이면 problem의 문제를 풀어 mode=REVIEW로 제출한다 (포인트를 아직 적지 않은 질문에만 나온다). BLANKS면 blanks의 빈칸에 낱말을 적어, EXPLAIN이면
     * 말이나 글로 답해 설명 답으로 제출한다. EXPLAIN은 빈칸 문장이 없는 질문에만 나온다.
     * blanks: kind가 BLANKS일 때만. 빈칸 문장({답|다른 답} 표시가 든 줄)이다. 화면이 적는 동안 맞은 칸을 바로 알려 주려고 답을 함께 준다.
     *   이미 배운 질문의 답이고 카드 복습도 같은 것을 준다. 일정에 반영하는 판정은 서버가 다시 한다.
     * anchor: 레슨 페이지에서 이 질문의 구간 id (예: q2). 놓쳤을 때 다시 읽을 곳이다.
     * last: 졸업 확인(마지막 복습)인지.
     * relearn: 두 번 연속 놓친 질문이다. 묻기 전에 레슨의 그 구간을 다시 읽게 한다.
     * 포인트와 모범 답은 여기서 주지 않는다. 답을 낸 뒤에 받는다
     */
    public record ReviewItem(long coreQuestionId, String lessonKey, String lessonTitle, String anchor, String text,
            Kind kind, boolean last, boolean relearn, LocalDate dueDate, QuestionView problem, List<String> blanks) {
    }

    /**
     * items: 오늘 복습할 질문. 하루 한도(오늘 이미 한 것을 뺀 만큼)까지만 준다. 한도는 회원이 고른 학습량을 따른다 ({@link StudyPace}).
     * later: 복습할 때가 되었지만 한도를 넘어 다음 날로 넘긴 질문 수. doneToday: 오늘 이미 복습한 질문 수
     */
    public record TodayReviews(List<ReviewItem> items, int later, int doneToday) {
    }

    /** 한 번에 더 달라고 할 수 있는 가장 큰 수 */
    static final int MAX_EXTRA = 50;

    /**
     * extra: 하루 한도와 상관없이 더 받을 질문 수 (2026-12-13). 화면이 한도를 채운 뒤 "더 하기"를 눌렀을 때 보낸다.
     * 더 주는 것도 복습할 때가 된 질문뿐이라 간격을 당기지 않는다. 오히려 한도 때문에 늦어지던 복습을 제때 한다.
     * 하루 한도는 며칠 쉬고 돌아온 사람이 쌓인 양에 질리지 않게 하려는 것이라, 스스로 더 하겠다는 사람을 막을 이유가 없다.
     * 오늘 할 일(오늘 화면의 복습 수, 다 한 날)은 그대로 하루 한도로 따진다
     */
    @GetMapping("/api/me/reviews/today")
    public TodayReviews today(@CurrentUser long userId, @RequestParam(defaultValue = "0") int extra) {
        if (extra < 0 || extra > MAX_EXTRA) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "extra는 0~" + MAX_EXTRA + "이다");
        }
        LocalDate today = ServiceDates.today(clock);
        int done = progresses.checkedToday(userId, today);
        int room = Math.max(0, pace.on(userId, today).reviewLimit() - done) + extra;
        // 요금제 범위 밖 레슨의 질문은 일정을 남겨 두고 묻지 않는다
        ReviewScope scope = ReviewScope.of(plans.access(userId));
        List<ReviewItem> items = new ArrayList<>();
        for (Due due : progresses.due(userId, today, room, scope)) {
            toItem(userId, due).ifPresent(items::add);
        }
        return new TodayReviews(items, Math.max(0, progresses.dueCount(userId, today, scope) - items.size()), done);
    }

    /** 하루에 내는 적용 문제의 수. 근거 자료 없이 부담을 보고 정한 값이다. 복습은 핵심 질문이 중심이고 문제는 짧은 마무리다 */
    static final int DAILY_APPLICATIONS = 3;

    /**
     * 적용 문제 하나: 오늘 답한 핵심 질문(text)을 다른 상황에 써 보는 문제다. 답은 mode=PRACTICE로 제출한다.
     * anchor: 레슨 페이지에서 그 질문의 구간 id. 틀렸을 때 다시 읽을 곳이다
     */
    public record Application(long coreQuestionId, String lessonKey, String lessonTitle, String anchor, String text,
            QuestionView problem) {
    }

    /**
     * 오늘의 복습을 마친 뒤에 낼 적용 문제 (2026-12-18). 하루 {@link #DAILY_APPLICATIONS}개까지, 오늘 이미 푼 것을 빼고 준다.
     * 오늘 통과한 핵심 질문에서 아직 안 푼 문제를 질문마다 하나씩 고른다. 놓친 질문은 내일 다시 묻고 나서 적용한다.
     * 졸업에 가까운 질문이 먼저다: 곧 더는 묻지 않아서 적용해 볼 기회가 적게 남았다.
     * 맞혀도 틀려도 복습 일정은 바뀌지 않는다. 낼 문제가 없으면 빈 목록이다
     */
    @GetMapping("/api/me/reviews/applications")
    public List<Application> applications(@CurrentUser long userId) {
        LocalDate today = ServiceDates.today(clock);
        int room = DAILY_APPLICATIONS - progresses.appliedToday(userId, today);
        List<Application> applications = new ArrayList<>();
        if (room <= 0) {
            return applications;
        }
        for (Core core : progresses.passedToday(userId, today, ReviewScope.of(plans.access(userId)))) {
            lessons.problemForCoreQuestion(userId, core.id())
                    .filter(ReviewProblem::fresh)
                    .ifPresent(problem -> applications.add(new Application(core.id(), core.lessonKey(),
                            core.lessonTitle(), core.key(), core.text(), problem.question())));
            if (applications.size() >= room) {
                break;
            }
        }
        return applications;
    }

    /**
     * 질문에 직접 답한 것(빈칸, 글이나 말, 스스로 체크)을 판정한다. 오늘 복습이 예정된 질문이면 일정에 반영하고, 아니면 연습으로 기록한다.
     * 면접 대비 연습(practice)은 예정된 질문이어도 일정에 반영하지 않는다
     */
    @PostMapping("/api/me/reviews/explanations")
    public ExplanationService.Result explain(@CurrentUser long userId, @Valid @RequestBody ExplanationRequest request) {
        return explanations.submit(userId, request);
    }

    /** 머릿속으로 답한 뒤 스스로 체크할 때 보는 포인트와 모범 답. 배운 질문만 볼 수 있다 */
    @GetMapping("/api/me/core-questions/{coreQuestionId}/answer-key")
    public AnswerKey answerKey(@CurrentUser long userId, @PathVariable long coreQuestionId) {
        return explanations.answerKey(userId, coreQuestionId);
    }

    /**
     * 카드 복습의 카드 한 장. 앞면은 질문(text), 뒷면은 포인트와 모범 답이다.
     * unit: 과정 이름. 화면이 과정별로 고를 때 쓴다. weak: 최근 30일의 복습에서 놓친 적이 있는 질문.
     * missedOn: 그 30일 안에서 마지막으로 놓친 날(없으면 null). learnedOn: 이 질문을 배운 날. 화면이 "최근에 놓친 질문", "최근에 배운 레슨" 모음을 만들 때 쓴다.
     * blanks: 빈칸 채우기 카드의 줄({답|다른 답} 표시가 든 글). 적지 않은 질문은 null이고 화면은 뒤집는 카드로 낸다.
     * marked: 다시 볼 카드로 표시해 둔 질문. 화면은 이 표시로 "다시 볼 카드" 모음을 만든다
     */
    public record Card(long coreQuestionId, String lessonKey, String lessonTitle, String unit, String anchor,
            String text, List<String> points, List<String> blanks, String modelAnswer, boolean weak, LocalDate missedOn,
            LocalDate learnedOn, boolean marked) {
    }

    /** 카드 복습에서 "놓친 적이 있다"고 보는 기간(일) */
    static final int CARD_WEAK_DAYS = 30;

    /**
     * 카드 복습에 낼 질문 전부: 배운 질문 가운데 포인트와 모범 답이 있는 것. 졸업한 질문도 낸다.
     * 이미 배운 질문이라 답을 함께 준다 (스스로 체크할 때의 answer-key와 같은 범위). 화면은 질문을 먼저 보이고 누르면 뒤집는다.
     * 다시 볼 카드 표시(marked)는 저장하지만 복습 일정에는 반영하지 않는다: 스스로 매긴 표시는 채점보다 후하다
     */
    @GetMapping("/api/me/cards")
    public List<Card> cards(@CurrentUser long userId) {
        LocalDate since = ServiceDates.today(clock).minusDays(CARD_WEAK_DAYS);
        return progresses.cards(userId, since, ReviewScope.of(plans.access(userId))).stream()
                .map(card -> new Card(card.core().id(), card.core().lessonKey(), card.core().lessonTitle(),
                        card.unit(), card.core().key(), card.core().text(), card.core().points(),
                        card.core().blanks(), card.core().answer(), card.missedOn() != null, card.missedOn(),
                        card.learnedOn(), card.marked()))
                .toList();
    }

    /**
     * 카드를 다시 볼 카드로 표시한다 (2026-12-13). 배운 질문만 표시할 수 있다. 같은 요청을 다시 보내도 결과는 같다.
     * 표시는 책갈피일 뿐이다: 복습 일정도 기록도 바꾸지 않는다
     */
    @PutMapping("/api/me/cards/{coreQuestionId}/mark")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markCard(@CurrentUser long userId, @PathVariable long coreQuestionId) {
        if (!progresses.markCard(userId, coreQuestionId, clock.instant())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "배운 질문만 표시할 수 있다");
        }
    }

    /** 표시를 끈다. 표시한 적이 없어도 된다 */
    @DeleteMapping("/api/me/cards/{coreQuestionId}/mark")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unmarkCard(@CurrentUser long userId, @PathVariable long coreQuestionId) {
        progresses.unmarkCard(userId, coreQuestionId);
    }

    /** 확인할 방법이 없는 질문(포인트도 문제도 없다)은 건너뛴다 */
    private Optional<ReviewItem> toItem(long userId, Due due) {
        Kind kind = CoreQuestionSchedule.kind(due.core().hasPoints(), due.core().hasBlanks());
        Optional<ReviewProblem> problem = kind == Kind.PROBLEM
                ? lessons.problemForCoreQuestion(userId, due.core().id())
                : Optional.empty();
        if (kind == Kind.PROBLEM && problem.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(new ReviewItem(due.core().id(), due.core().lessonKey(), due.core().lessonTitle(),
                due.core().key(), due.core().text(), kind, due.stage() == CoreQuestionSchedule.LAST,
                CoreQuestionSchedule.relearn(due.misses()), due.dueDate(),
                kind == Kind.PROBLEM ? problem.get().question() : null,
                kind == Kind.BLANKS ? due.core().blanks() : null));
    }
}

package app.retrievo.learning;

import app.retrievo.auth.CurrentUser;
import app.retrievo.common.ServiceDates;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 오늘 화면 (ADR-025). 오늘 끝낸 확인, 연속 학습, 이번 주에 푼 문제, 최근 기억률, 배운 개념, 장기 기억 개념, 꺼낸 횟수.
 * 최근 기억률은 내려갈 수 있는 값이지만 복습하면 회복되는 최근 30일 값이라 오늘 화면에 둔다 (2026-11-28 결정).
 * 모두 실제 풀이 기록에서 센 값이다.
 */
@RestController
@Transactional(readOnly = true)
public class HomeController {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final ReviewDue reviewDue;
    private final DayActivity dayActivity;
    private final Visits visits;
    private final WeakQuestions weakQuestions;
    private final StudyPace studyPace;

    HomeController(JdbcClient jdbc, Clock clock, ReviewDue reviewDue, DayActivity dayActivity, Visits visits,
            WeakQuestions weakQuestions, StudyPace studyPace) {
        this.studyPace = studyPace;
        this.weakQuestions = weakQuestions;
        this.visits = visits;
        this.jdbc = jdbc;
        this.reviewDue = reviewDue;
        this.dayActivity = dayActivity;
        this.clock = clock;
    }

    /**
     * checksDone: 오늘 끝낸 확인 수. checksTotal: 끝낸 것과 남은 것을 더한 오늘 확인 전체.
     * checksLater: 복습할 때가 되었지만 하루 한도를 넘어 다음 날로 넘긴 수. 원하면 오늘 더 할 수 있다 ({@link ReviewController}).
     * pace: 오늘 쓰는 하루 학습량 ({@link StudyPace}). 오늘 할 일의 새 레슨 수와 복습 한도다.
     * streak: 답을 낸 날이 이어진 일수. 오늘 아직 답을 내지 않았으면 어제까지 센 값.
     * activeDates: 이번 주(월~일) 가운데 답을 낸 날.
     * learned: 학습을 마친 개념 수. longTerm: 21일 뒤에도 기억한 개념 수. retrievals: 지금까지 낸 답 수.
     * weekSolved: 이번 주(월~일)에 답을 낸 날마다 낸 답 수, 그 가운데 복습 수, 복습을 남기지 않았는지
     * ({@link DayActivity.Day}). 답이 없는 날은 빠진다.
     * recall: 최근 30일(오늘 포함) 동안 복습에서 통과한 수와 전체 수. 비율은 화면이 계산한다.
     * weakQuestions: 최근 30일의 복습에서 놓친 질문. 많이 놓친 것부터 5개까지 ({@link WeakQuestions}).
     * 확인(checks)은 핵심 질문 단위의 복습이고, 답을 낸 날과 낸 답에는 핵심 질문에 직접 답한 것도 센다 (ADR-027)
     */
    public record Home(LocalDate today, int checksDone, int checksTotal, int streak, List<LocalDate> activeDates,
            int learned, int longTerm, int retrievals, List<DayActivity.Day> weekSolved,
            ReportController.Rate recall, List<WeakQuestions.Question> weakQuestions, int checksLater,
            StudyPace.Pace pace) {
    }

    /** 최근 기억률을 세는 기간. 오늘을 포함한 날 수 */
    static final int RECALL_DAYS = 30;

    @GetMapping("/api/me/home")
    public Home home(@CurrentUser long userId) {
        LocalDate today = ServiceDates.today(clock);
        // 앱을 연 날을 남긴다. 화면에는 보여 주지 않고 운영 지표로만 쓴다 (docs/ops-records.md)
        visits.record(userId, today);
        // 오늘의 복습은 핵심 질문 단위다 (ADR-027). 하루 한도를 넘는 것은 다음 날로 넘기므로 오늘 할 일에 넣지 않는다
        ReviewDue.Today reviews = reviewDue.of(userId, today);
        int done = reviews.done();
        int due = reviews.due();

        // 답을 낸 날: 문제를 풀었거나 핵심 질문에 직접 답한 날
        List<LocalDate> dates = jdbc.sql("""
                        select service_date from answer_submission where user_id = ?
                        union
                        select service_date from explanation_answer where user_id = ?
                        order by service_date
                        """)
                .params(userId, userId).query(LocalDate.class).list();
        LocalDate weekStart = Streaks.weekStart(today);
        List<LocalDate> thisWeek = dates.stream().filter(d -> !d.isBefore(weekStart)).toList();

        record Counts(int learned, int longTerm) {
        }
        Counts counts = jdbc.sql("""
                        select count(*) filter (where best_stage >= 1) as learned,
                               count(*) filter (where best_stage >= 4) as long_term
                        from concept_progress where user_id = ?
                        """)
                .param(userId)
                .query((rs, n) -> new Counts(rs.getInt("learned"), rs.getInt("long_term")))
                .single();
        int retrievals = jdbc.sql("""
                        select (select count(*) from answer_submission where user_id = ?)
                             + (select count(*) from explanation_answer where user_id = ?)
                        """)
                .params(userId, userId).query(Integer.class).single();

        List<DayActivity.Day> weekSolved = dayActivity.since(userId, weekStart);
        // 며칠 뒤에 다시 꺼내 본 결과: 핵심 질문의 복습(문제와 설명)과, 그 전의 개념 단위 지연 확인
        ReportController.Rate recall = jdbc.sql("""
                        select count(*) filter (where passed) as correct, count(*) as total
                        from (select passed from review_check where user_id = ? and service_date > ?
                              union all
                              select s.correct from answer_submission s
                              where s.user_id = ? and s.is_delayed_check and s.service_date > ?
                                and not exists (select 1 from review_check r where r.answer_submission_id = s.id)) c
                        """)
                .params(userId, today.minusDays(RECALL_DAYS), userId, today.minusDays(RECALL_DAYS))
                .query((rs, n) -> new ReportController.Rate(rs.getInt("correct"), rs.getInt("total")))
                .single();

        return new Home(today, done, done + due, Streaks.count(dates, today), thisWeek, counts.learned(),
                counts.longTerm(), retrievals, weekSolved, recall,
                weakQuestions.since(userId, today.minusDays(RECALL_DAYS)), reviews.later(),
                studyPace.on(userId, today));
    }
}

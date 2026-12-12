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
 * 기록 화면 (20장). 모두 실제 풀이·확인 기록에서 센 값이다. 예상치나 모델 값은 넣지 않는다 (1장 "숫자는 측정한 것만").
 * 비율은 맞힌 수와 전체 수를 함께 준다. 화면이 표본이 적은지 보고 판단한다.
 */
@RestController
@Transactional(readOnly = true)
public class ReportController {

    /** 학습한 날을 보여주는 기간: 최근 26주 */
    static final int ACTIVITY_DAYS = 26 * 7;

    /** 자주 놓치는 질문과 과정별 기억률을 세는 기간. 오늘을 포함한 날 수. 오늘 화면의 최근 기억률과 같다 */
    static final int RECENT_DAYS = HomeController.RECALL_DAYS;

    /** 자주 놓치는 질문을 몇 개까지 보여 주는지 */
    static final int WEAK_LIMIT = 5;

    private final JdbcClient jdbc;
    private final Clock clock;
    private final DayActivity dayActivity;

    ReportController(JdbcClient jdbc, Clock clock, DayActivity dayActivity) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.dayActivity = dayActivity;
    }

    public record Rate(int correct, int total) {
    }

    /**
     * 기억 곡선의 점. learnedDay: 레슨에서 처음 낸 답의 정답률(배운 날). 다시 푼 답은 세지 않는다 (ADR-021).
     * day1, day3, day7, day18: 그 간격의 복습에서 통과한 비율. 핵심 질문의 복습(review_check.stage_before 1~4)에
     * 그 전의 개념 단위 지연 확인(delayed_check.attempt_no 1~3 = 3일, 7일, 21일)을 더한다. 21일 확인은 day18에 넣는다.
     * 놓친 뒤 다음 날 다시 물은 것도 그 단계의 복습으로 센다.
     * day21: day18과 같은 값. 화면이 옮겨 갈 때까지만 둔다
     */
    public record Curve(Rate learnedDay, Rate day1, Rate day3, Rate day7, Rate day18, Rate day21) {
    }

    /** 개념의 단계별 수. learning = 배우는 중(0), passed1~3 = 통과한 확인 수, graduated = 졸업(4) */
    public record Stages(int learning, int passed1, int passed2, int passed3, int graduated) {
    }

    /**
     * 최근 복습에서 놓친 핵심 질문 하나. lessonKey와 anchor는 레슨 페이지의 그 구간을 가리킨다.
     * misses: 기간 안의 복습에서 놓친 횟수. total: 기간 안에 복습한 횟수. lastMissedOn: 마지막으로 놓친 날
     */
    public record WeakQuestion(long coreQuestionId, String lessonKey, String lessonTitle, String anchor, String text,
            int misses, int total, LocalDate lastMissedOn) {
    }

    /** 과정 하나의 최근 복습 통과 수와 전체 수 */
    public record UnitRecall(String unit, int correct, int total) {
    }

    /**
     * retrievals: 지금까지 낸 답 수(꺼낸 횟수).
     * activity: 최근 26주 동안 답을 낸 날 ({@link DayActivity.Day}. 답이 없는 날은 빠진다).
     * weakQuestions: 최근 30일의 복습에서 놓친 질문. 많이 놓친 것부터, 같으면 최근에 놓친 것부터 5개까지.
     * unitRecall: 최근 30일에 복습한 과정마다의 통과율. 과정 순서대로 주고, 복습이 없던 과정은 빠진다
     */
    public record Report(LocalDate today, Curve curve, Stages stages, int retrievals, List<DayActivity.Day> activity,
            List<WeakQuestion> weakQuestions, List<UnitRecall> unitRecall) {
    }

    @GetMapping("/api/me/report")
    public Report report(@CurrentUser long userId) {
        LocalDate today = ServiceDates.today(clock);
        LocalDate recent = today.minusDays(RECENT_DAYS);
        return new Report(today, curve(userId), stages(userId), retrievals(userId),
                dayActivity.since(userId, today.minusDays(ACTIVITY_DAYS - 1)),
                weakQuestions(userId, recent), unitRecall(userId, recent));
    }

    private Curve curve(long userId) {
        Rate learned = jdbc.sql("""
                        select count(*) filter (where correct) as correct, count(*) as total
                        from answer_submission
                        where user_id = ? and not is_delayed_check and first_attempt
                        """)
                .param(userId)
                .query((rs, n) -> new Rate(rs.getInt("correct"), rs.getInt("total")))
                .single();
        Rate[] checks = {new Rate(0, 0), new Rate(0, 0), new Rate(0, 0), new Rate(0, 0)};
        jdbc.sql("""
                        select step, count(*) filter (where passed) as correct, count(*) as total
                        from (select stage_before as step, passed from review_check
                              where user_id = ? and stage_before between 1 and 4
                              union all
                              select attempt_no + 1, result = 'CORRECT' from delayed_check
                              where user_id = ? and attempt_no between 1 and 3) c
                        group by step
                        """)
                .params(userId, userId)
                .query(rs -> {
                    checks[rs.getInt("step") - 1] = new Rate(rs.getInt("correct"), rs.getInt("total"));
                });
        return new Curve(learned, checks[0], checks[1], checks[2], checks[3], checks[3]);
    }

    private Stages stages(long userId) {
        int[] counts = new int[5];
        jdbc.sql("select stage, count(*) as n from concept_progress where user_id = ? group by stage")
                .param(userId)
                .query(rs -> {
                    counts[rs.getInt("stage")] = rs.getInt("n");
                });
        return new Stages(counts[0], counts[1], counts[2], counts[3], counts[4]);
    }

    private int retrievals(long userId) {
        return jdbc.sql("""
                        select (select count(*) from answer_submission where user_id = ?)
                             + (select count(*) from explanation_answer where user_id = ?)
                        """)
                .params(userId, userId).query(Integer.class).single();
    }

    /** after 다음 날부터의 복습에서 놓친 질문. 인정으로 통과로 바로잡은 복습은 놓친 것으로 세지 않는다 */
    private List<WeakQuestion> weakQuestions(long userId, LocalDate after) {
        return jdbc.sql("""
                        select c.id, l.external_key as lesson_key, l.title as lesson_title, c.external_key, c.text,
                               count(*) filter (where not r.passed) as misses, count(*) as total,
                               max(r.service_date) filter (where not r.passed) as last_missed
                        from review_check r
                        join core_question c on c.id = r.core_question_id
                        join lesson l on l.id = c.lesson_id
                        where r.user_id = ? and r.service_date > ? and c.active
                        group by c.id, l.external_key, l.title, c.external_key, c.text
                        having count(*) filter (where not r.passed) > 0
                        order by misses desc, last_missed desc, c.id
                        limit ?
                        """)
                .params(userId, after, WEAK_LIMIT)
                .query((rs, n) -> {
                    String lessonKey = rs.getString("lesson_key");
                    String key = rs.getString("external_key");
                    return new WeakQuestion(rs.getLong("id"), lessonKey.substring(lessonKey.indexOf('/') + 1),
                            rs.getString("lesson_title"), key.substring(key.lastIndexOf('/') + 1),
                            rs.getString("text"), rs.getInt("misses"), rs.getInt("total"),
                            rs.getObject("last_missed", LocalDate.class));
                })
                .list();
    }

    private List<UnitRecall> unitRecall(long userId, LocalDate after) {
        return jdbc.sql("""
                        select u.title as unit, count(*) filter (where r.passed) as correct, count(*) as total
                        from review_check r
                        join core_question c on c.id = r.core_question_id
                        join lesson l on l.id = c.lesson_id
                        join unit u on u.id = l.unit_id
                        where r.user_id = ? and r.service_date > ?
                        group by u.id, u.title, u.sort_order
                        order by u.sort_order, u.id
                        """)
                .params(userId, after)
                .query((rs, n) -> new UnitRecall(rs.getString("unit"), rs.getInt("correct"), rs.getInt("total")))
                .list();
    }
}

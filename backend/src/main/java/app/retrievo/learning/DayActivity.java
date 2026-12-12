package app.retrievo.learning;

import app.retrievo.plan.Plans;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 날마다 얼마나 학습했는지. 오늘 화면의 이번 주와 기록 화면의 달력이 같은 계산을 쓴다 (2026-12-12).
 * 모두 실제 기록에서 센 값이다.
 */
@Component
public class DayActivity {

    private final JdbcClient jdbc;
    private final Plans plans;

    DayActivity(JdbcClient jdbc, Plans plans) {
        this.jdbc = jdbc;
        this.plans = plans;
    }

    /**
     * 답을 낸 날 하루. count: 그날 낸 답 수(레슨 문제, 복습, 연습을 모두 센다). reviews: 그 가운데 일정에 반영된 복습 수.
     * cleared: 그날 복습을 남기지 않았다. 기다리던 질문을 모두 복습했거나 하루 한도를 채웠다. 복습할 것이 없던 날도 true다.
     * lessonGoal: 그날 배우기로 한 새 레슨 수. 하루 한도와 함께 그날 쓰던 학습량을 따른다 ({@link StudyPace}).
     * 학습량을 나중에 바꿔도 지난 날의 값은 그대로다.
     * 화면은 cleared이고 그날 새 레슨도 lessonGoal만큼 마쳤으면 "다 한 날"로, 아니면 "조금 한 날"로 그린다.
     * 레슨을 마친 날은 화면이 개념의 learnedOn에서 센다
     */
    public record Day(LocalDate date, int count, int reviews, boolean cleared, int lessonGoal) {
    }

    /**
     * from(포함)부터 답을 낸 날을 날짜순으로. 답이 없는 날은 빠진다.
     * 지난 날에 복습이 남았는지는 기록에서 되짚는다: 그날까지 예정이었는데 그 뒤에야 복습한 질문(review_check.due_date는 확인할 때의 예정일)이나,
     * 그날까지 예정이었고 지금도 기다리는 질문이 있으면 남긴 것이다. 지금 기다리는 질문은 오늘의 복습({@link ReviewDue})처럼 요금제 범위 안에서만 센다.
     * 인정으로 복습을 바로잡으면 예정일이 바뀌어 지난 날의 값이 드물게 달라질 수 있다
     */
    public List<Day> since(long userId, LocalDate from) {
        return jdbc.sql("""
                        with days as (
                            select service_date as d, count(*) as n
                            from (select service_date from answer_submission
                                  where user_id = :user and service_date >= :from
                                  union all
                                  select service_date from explanation_answer
                                  where user_id = :user and service_date >= :from) a
                            group by service_date
                        ), reviewed as (
                            select service_date as d, count(*) as n
                            from review_check where user_id = :user and service_date >= :from
                            group by service_date
                        )
                        select days.d, days.n, coalesce(reviewed.n, 0) as reviews,
                               (select count(*) from review_check late
                                where late.user_id = :user and late.due_date <= days.d and late.service_date > days.d)
                             + (select count(*)
                                from core_question_progress p join core_question c on c.id = p.core_question_id
                                where p.user_id = :user and p.due_date <= days.d and c.active
                        """ + ReviewScope.of(plans.access(userId)).filter("c.id") + """
                               ) as waiting,
                        """ + StudyPace.lessonsSql(":user", "days.d") + """
                               as lesson_goal
                        from days left join reviewed on reviewed.d = days.d
                        order by days.d
                        """)
                .param("user", userId)
                .param("from", from)
                .query((rs, n) -> {
                    int reviews = rs.getInt("reviews");
                    int lessonGoal = rs.getInt("lesson_goal");
                    boolean cleared = reviews >= StudyPace.limitFor(lessonGoal) || rs.getInt("waiting") == 0;
                    return new Day(rs.getObject("d", LocalDate.class), rs.getInt("n"), reviews, cleared, lessonGoal);
                })
                .list();
    }
}

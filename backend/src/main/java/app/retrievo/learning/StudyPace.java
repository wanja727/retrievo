package app.retrievo.learning;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 회원이 고른 하루 학습량 (2026-12-13). 고르는 것은 하루에 배울 새 레슨 수 하나이고, 하루 복습 한도는 거기서 따라 나온다.
 *
 * <ul>
 *   <li>복습 한도 = 레슨 수 × {@link CoreQuestionSchedule#DAILY_LIMIT}. 레슨 하나를 배우면 그 질문들이 네 번 돌아오므로,
 *       레슨만 늘리고 한도를 그대로 두면 복습이 계속 밀려 간격이 늘어진다
 *   <li>복습 수만 따로 고르게 하지 않는다. 복습 수는 일정이 정하는 값이라 때가 된 질문보다 큰 목표는 뜻이 없다.
 *       그날 한도를 넘겨 더 하고 싶으면 복습을 마친 화면에서 더 한다 ({@link ReviewController})
 *   <li>복습 간격(1일, 3일, 7일, 18일)은 바꾸지 않는다. 빨리 익히는 길은 같은 질문을 일찍 다시 보는 것이 아니라 레슨을 더 배우는 것이다
 *   <li>바꾼 날마다 한 줄을 남기고 그날부터 쓴다. 지난 날의 "다 한 날"은 그날의 학습량으로 따진다 ({@link DayActivity})
 * </ul>
 */
@Component
public class StudyPace {

    static final int DEFAULT_LESSONS = 1;
    static final int MAX_LESSONS = 5;

    private final JdbcClient jdbc;

    StudyPace(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * lessons: 하루에 배울 새 레슨 수. reviewLimit: 하루 복습 한도.
     * reviewsPerLesson, maxLessons: 화면이 고를 수 있는 값을 그릴 때 쓴다
     */
    public record Pace(int lessons, int reviewLimit, int reviewsPerLesson, int maxLessons) {

        static Pace of(int lessons) {
            return new Pace(lessons, limitFor(lessons), CoreQuestionSchedule.DAILY_LIMIT, MAX_LESSONS);
        }
    }

    static int limitFor(int lessons) {
        return lessons * CoreQuestionSchedule.DAILY_LIMIT;
    }

    /**
     * date에 쓰는 레슨 수를 고르는 SQL 식. user와 date에는 그 자리에 넣을 식(이름 붙인 매개변수나 칸)을 준다.
     * 날마다의 값을 한 질의에서 구하는 곳({@link DayActivity})이 쓴다
     */
    static String lessonsSql(String user, String date) {
        return """
                coalesce((select sp.lessons from study_pace sp
                          where sp.user_id = %s and sp.service_date <= %s
                          order by sp.service_date desc limit 1), %d)
                """.formatted(user, date, DEFAULT_LESSONS);
    }

    /** date에 쓰는 학습량. 그날이나 그 전에 마지막으로 고른 값이고, 고른 적이 없으면 레슨 1개다 */
    public Pace on(long userId, LocalDate date) {
        int lessons = jdbc.sql("select " + lessonsSql("?", "?"))
                .params(userId, date).query(Integer.class).single();
        return Pace.of(lessons);
    }

    /** today부터 쓸 레슨 수를 고른다. 같은 날 다시 고르면 그날의 값을 바꾼다 */
    Pace choose(long userId, int lessons, LocalDate today, Instant now) {
        if (lessons < DEFAULT_LESSONS || lessons > MAX_LESSONS) {
            throw new IllegalArgumentException("하루 레슨 수는 1~" + MAX_LESSONS + "개다: " + lessons);
        }
        jdbc.sql("""
                        insert into study_pace (user_id, service_date, lessons, updated_at)
                        values (?, ?, ?, ?)
                        on conflict (user_id, service_date)
                        do update set lessons = excluded.lessons, updated_at = excluded.updated_at
                        """)
                .params(userId, today, lessons, Timestamp.from(now)).update();
        return Pace.of(lessons);
    }
}

package app.retrievo.learning;

import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 자주 놓치는 질문: 최근 복습에서 놓친 핵심 질문. 오늘 화면이 보여 준다.
 * 처음에는 기록 화면에 있었는데, 다시 볼 곳은 날마다 여는 화면에 있어야 손이 간다 (2026-12-12 사용자 의견)
 */
@Component
class WeakQuestions {

    /** 한 번에 주는 질문 수 */
    static final int LIMIT = 5;

    private final JdbcClient jdbc;

    WeakQuestions(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * 최근 복습에서 놓친 핵심 질문 하나. lessonKey와 anchor는 레슨 페이지의 그 구간을 가리킨다.
     * misses: 기간 안의 복습에서 놓친 횟수. total: 기간 안에 복습한 횟수. lastMissedOn: 마지막으로 놓친 날
     */
    public record Question(long coreQuestionId, String lessonKey, String lessonTitle, String anchor, String text,
            int misses, int total, LocalDate lastMissedOn) {
    }

    /**
     * after 다음 날부터의 복습에서 놓친 질문. 많이 놓친 것부터, 같으면 최근에 놓친 것부터 LIMIT개까지.
     * 인정으로 통과로 바로잡은 복습은 놓친 것으로 세지 않는다
     */
    List<Question> since(long userId, LocalDate after) {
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
                .params(userId, after, LIMIT)
                .query((rs, n) -> {
                    String lessonKey = rs.getString("lesson_key");
                    String key = rs.getString("external_key");
                    return new Question(rs.getLong("id"), lessonKey.substring(lessonKey.indexOf('/') + 1),
                            rs.getString("lesson_title"), key.substring(key.lastIndexOf('/') + 1),
                            rs.getString("text"), rs.getInt("misses"), rs.getInt("total"),
                            rs.getObject("last_missed", LocalDate.class));
                })
                .list();
    }
}

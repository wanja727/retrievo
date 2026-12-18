package app.retrievo.learning;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** 복습을 어디까지 해 봤는지. 의견을 물을 때를 정하는 데 쓴다 (feedback/FeedbackAsks) */
@Component
public class ReviewMilestones {

    /** 3일 뒤 복습의 단계 ({@link CoreQuestionSchedule}) */
    private static final int DAY3_STAGE = 2;

    private final JdbcClient jdbc;

    ReviewMilestones(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 3일 뒤 복습을 한 번이라도 했는가. 놓쳤어도 해 본 것이다 */
    public boolean triedDay3(long userId) {
        return jdbc.sql("select exists (select 1 from review_check where user_id = ? and stage_before >= ?)")
                .params(userId, DAY3_STAGE).query(Boolean.class).single();
    }

    /** 모든 질문을 18일 뒤 복습까지 통과한 레슨이 하나라도 있는가 */
    public boolean graduatedLesson(long userId) {
        return jdbc.sql("""
                        select exists (
                            select 1
                            from core_question c
                            left join core_question_progress p on p.core_question_id = c.id and p.user_id = ?
                            where c.active
                            group by c.lesson_id
                            having bool_and(coalesce(p.stage, 0) >= ?))
                        """)
                .params(userId, CoreQuestionSchedule.GRADUATED).query(Boolean.class).single();
    }
}

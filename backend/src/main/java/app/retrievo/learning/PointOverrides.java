package app.retrievo.learning;

import app.retrievo.learning.ExplanationAnswers.PointView;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 학습자가 "빠졌어요" 판정을 "맞게 말했어요"로 인정한 기록 (point_override).
 * 판정이 자주 뒤집히는 포인트를 찾아 포인트 문장을 고치는 자료다 (docs/point-overrides.md)
 */
@Repository
class PointOverrides {

    private final JdbcClient jdbc;

    PointOverrides(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 이 답에서 인정한 포인트의 자리(0부터), 작은 것부터 */
    List<Integer> indexes(long explanationAnswerId) {
        return jdbc.sql("""
                        select point_index from point_override where explanation_answer_id = ? order by point_index
                        """)
                .param(explanationAnswerId).query(Integer.class).list();
    }

    /** 그때의 질문 키, 포인트 문장, 답, 채점 코멘트를 함께 남긴다. 이미 인정한 포인트면 아무것도 하지 않는다 */
    void insert(long userId, long explanationAnswerId, long coreQuestionId, int pointIndex, PointView point,
            String answerText, Instant now) {
        jdbc.sql("""
                        insert into point_override
                            (user_id, explanation_answer_id, core_question_id, question_key, point_index, point_text,
                             answer_text, grader_comment, created_at)
                        select ?, ?, c.id, c.external_key, ?, ?, ?, ?, ?::timestamptz
                        from core_question c where c.id = ?
                        on conflict (explanation_answer_id, point_index) do nothing
                        """)
                .params(userId, explanationAnswerId, pointIndex, point.point(), answerText, point.comment(),
                        Timestamp.from(now), coreQuestionId)
                .update();
    }

    void delete(long explanationAnswerId, int pointIndex) {
        jdbc.sql("delete from point_override where explanation_answer_id = ? and point_index = ?")
                .params(explanationAnswerId, pointIndex).update();
    }
}

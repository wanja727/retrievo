package app.retrievo.learning;

import app.retrievo.auth.UserDataOwner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** 계정을 지울 때 이 사용자의 학습 기록을 모두 지운다. 다른 표를 가리키는 표부터 지운다 */
@Component
class LearningDataDeletion implements UserDataOwner {

    private final JdbcClient jdbc;

    LearningDataDeletion(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void deleteUserData(long userId) {
        delete("""
                delete from review_check_correction
                where review_check_id in (select id from review_check where user_id = ?)
                """, userId);
        delete("delete from point_override where user_id = ?", userId);
        delete("delete from grading_incident where user_id = ?", userId);
        delete("delete from review_check where user_id = ?", userId);
        delete("delete from explanation_answer where user_id = ?", userId);
        delete("delete from card_mark where user_id = ?", userId);
        delete("delete from core_question_progress where user_id = ?", userId);
        delete("delete from concept_progress where user_id = ?", userId);
        delete("delete from delayed_check where user_id = ?", userId);
        delete("delete from answer_submission where user_id = ?", userId);
        delete("delete from user_visit where user_id = ?", userId);
        delete("delete from study_time where user_id = ?", userId);
        delete("delete from study_pace where user_id = ?", userId);
    }

    private void delete(String sql, long userId) {
        jdbc.sql(sql).param(userId).update();
    }
}

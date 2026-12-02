package app.retrievo.learning;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 채점하지 못한 답(grading_incident). 모델을 부를 수 없었던 답(503)과 하루 한도를 넘어 막은 답(429)은
 * 설명 답 기록(explanation_answer)에 남지 않아서 여기에 따로 남긴다. 운영 지표 화면이 센다.
 * 학습자의 답은 남기지 않는다
 */
@Repository
class GradingIncidents {

    private static final int DETAIL_LENGTH = 300;

    private final JdbcClient jdbc;

    GradingIncidents(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** reason: 실패 이유. 길면 앞부분만 남긴다 */
    void failed(long userId, long coreQuestionId, String reason, LocalDate today, Instant now) {
        String detail = reason == null ? null : reason.substring(0, Math.min(reason.length(), DETAIL_LENGTH));
        insert(userId, coreQuestionId, "FAILED", detail, today, now);
    }

    void limited(long userId, long coreQuestionId, LocalDate today, Instant now) {
        insert(userId, coreQuestionId, "LIMITED", null, today, now);
    }

    private void insert(long userId, long coreQuestionId, String kind, String detail, LocalDate today, Instant now) {
        jdbc.sql("""
                        insert into grading_incident (user_id, core_question_id, kind, detail, service_date, created_at)
                        values (?, ?, ?, ?, ?, ?)
                        """)
                .params(userId, coreQuestionId, kind, detail, today, Timestamp.from(now))
                .update();
    }
}

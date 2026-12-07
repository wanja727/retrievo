package app.retrievo.learning;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 핵심 질문에 사용자가 직접 답한 기록 (explanation_answer) */
@Repository
class ExplanationAnswers {

    private static final TypeReference<List<PointView>> POINT_LIST = new TypeReference<>() {
    };

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    ExplanationAnswers(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** 포인트 하나의 판정. point는 답할 때의 포인트 글, comment는 채점한 모델의 한 문장(스스로 체크했으면 빈 글) */
    public record PointView(String point, boolean included, String comment) {
    }

    /** AI: 글이나 말로 답하고 모델이 채점. SELF: 머릿속으로 답하고 스스로 체크. BLANK: 빈칸에 낱말을 적고 정해 둔 답과 견줌 */
    enum Method {
        AI,
        SELF,
        BLANK
    }

    /** 저장할 답. AI로 채점했으면 answerText와 채점 정보가 있고, 스스로 체크했으면 null이다 */
    record NewAnswer(long userId, long coreQuestionId, UUID clientSubmissionId, Method method, String answerText,
            List<PointView> points, boolean passed, String model, Long inputTokens, Long outputTokens, Long millis,
            LocalDate serviceDate, Instant createdAt) {
    }

    /** 저장된 답. points와 passed는 채점한 그대로다. 학습자가 인정한 포인트({@link PointOverrides})는 들어 있지 않다 */
    record Saved(long id, long coreQuestionId, Method method, String answerText, List<PointView> points,
            boolean passed) {
    }

    /** 같은 제출이 이미 있으면 유니크 제약에 걸린다 (부르는 쪽이 처음 결과를 다시 읽는다) */
    long insert(NewAnswer answer) {
        return jdbc.sql("""
                        insert into explanation_answer
                            (user_id, core_question_id, client_submission_id, method, answer_text, point_results,
                             passed, model, input_tokens, output_tokens, millis, service_date, created_at)
                        values (?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?, ?, ?)
                        returning id
                        """)
                .params(answer.userId(), answer.coreQuestionId(), answer.clientSubmissionId(),
                        answer.method().name(), answer.answerText(), write(answer.points()), answer.passed(),
                        answer.model(), answer.inputTokens(), answer.outputTokens(), answer.millis(),
                        answer.serviceDate(), Timestamp.from(answer.createdAt()))
                .query(Long.class)
                .single();
    }

    Optional<Saved> find(long userId, UUID clientSubmissionId) {
        return jdbc.sql(SAVED_SELECT + "where user_id = ? and client_submission_id = ?")
                .params(userId, clientSubmissionId)
                .query(this::toSaved)
                .optional();
    }

    /** 판정을 바로잡는 동안 답을 잠근다. 같은 답의 인정이 동시에 와도 일정을 두 번 바꾸지 않는다 */
    Optional<Saved> lock(long userId, long id) {
        return jdbc.sql(SAVED_SELECT + "where user_id = ? and id = ? for update")
                .params(userId, id)
                .query(this::toSaved)
                .optional();
    }

    private static final String SAVED_SELECT = """
            select id, core_question_id, method, answer_text, point_results, passed
            from explanation_answer
            """;

    private Saved toSaved(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new Saved(rs.getLong("id"), rs.getLong("core_question_id"), Method.valueOf(rs.getString("method")),
                rs.getString("answer_text"), read(rs.getString("point_results")), rs.getBoolean("passed"));
    }

    /** 오늘 모델로 채점한 답 수. 하루 한도를 넘으면 스스로 체크하게 한다 */
    int gradedToday(long userId, LocalDate today) {
        return jdbc.sql("""
                        select count(*) from explanation_answer
                        where user_id = ? and service_date = ? and method = 'AI'
                        """)
                .params(userId, today).query(Integer.class).single();
    }

    private String write(List<PointView> points) {
        try {
            return json.writeValueAsString(points);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private List<PointView> read(String points) {
        try {
            return json.readValue(points, POINT_LIST);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("포인트 판정 JSON을 읽을 수 없다: " + points, e);
        }
    }
}

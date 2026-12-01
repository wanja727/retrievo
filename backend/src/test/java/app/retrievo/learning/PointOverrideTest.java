package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.content.ContentImporter;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 설명 답의 판정을 학습자가 바로잡는다: 모델이 빠졌다고 판정한 포인트를 "맞게 말했어요"라고 인정하면 통과로 세고,
 * 놓친 것으로 반영된 복습과 일정도 통과로 바로잡는다. 인정은 기록으로 남고, 되돌리면 모두 전으로 돌아간다.
 * 시작 시각은 2026-11-17 10:00 KST. 문제 파일(content/review.yaml)의 q1은 포인트 둘, q2는 포인트 하나다.
 * 테스트용 채점기는 답에 "포인트1"처럼 번호가 있으면 그 포인트가 들어 있다고 판정한다.
 */
class PointOverrideTest extends IntegrationTest {

    private static final LocalDate DAY0 = LocalDate.of(2026, 11, 17);

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    long userId;

    @BeforeEach
    void setUp() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
        userId = createUser("tester");
        learn("dev/review/a1");
        nextDays(1);
    }

    @Test
    void 빠진_포인트를_인정하면_통과가_되고_놓친_것으로_반영된_복습도_통과로_바로잡는다() throws Exception {
        JsonNode missed = body(explain("q1", "포인트1만 말했어요"));
        assertThat(missed.get("passed").asBoolean()).isFalse();
        assertThat(missed.get("accepted")).isEmpty();
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1)
                .containsEntry("due_date", date(DAY0.plusDays(2)));

        JsonNode accepted = body(accept(missed.get("id").asLong(), 1));

        assertThat(accepted.get("id").asLong()).isEqualTo(missed.get("id").asLong());
        assertThat(accepted.get("passed").asBoolean()).isTrue();
        assertThat(accepted.get("accepted")).hasSize(1);
        assertThat(accepted.get("accepted").get(0).asInt()).isEqualTo(1);
        // 채점한 판정은 그대로 보여 준다. 무엇을 인정했는지는 accepted로 구분한다
        assertThat(accepted.get("points").get(1).get("included").asBoolean()).isFalse();
        assertThat(accepted.get("points").get(1).get("comment").asText()).isEqualTo("빠졌어요");
        // 다음 복습은 처음부터 통과했을 때와 같다: 답한 날(1일째)부터 2일 뒤
        assertThat(accepted.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(accepted.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(3).toString());
        assertThat(accepted.get("review").get("relearn").asBoolean()).isFalse();

        assertThat(progress("q1")).containsEntry("stage", 2).containsEntry("best_stage", 2)
                .containsEntry("misses", 0).containsEntry("due_date", date(DAY0.plusDays(3)));
        assertThat(jdbc.queryForMap("select passed, stage_before, stage_after from review_check"))
                .containsEntry("passed", true).containsEntry("stage_before", 1).containsEntry("stage_after", 2);
        // 채점 모델의 판정은 고치지 않는다
        assertThat(jdbc.queryForObject("select passed from explanation_answer", Boolean.class)).isFalse();

        // 통과한 복습으로 센다: 내일 다시 묻지 않고, 기억률에도 통과로 들어간다
        JsonNode home = getJson("/api/me/home");
        assertThat(home.get("recall").get("correct").asInt()).isEqualTo(1);
        assertThat(home.get("recall").get("total").asInt()).isEqualTo(1);
        nextDays(1);
        assertThat(getJson("/api/me/reviews/today").get("items")).isEmpty();
        nextDays(1);
        assertThat(getJson("/api/me/reviews/today").get("items")).hasSize(1);
    }

    @Test
    void 인정할_때마다_그때의_포인트_문장과_답과_채점_코멘트를_기록으로_남긴다() throws Exception {
        long answerId = body(explain("q1", "포인트1만 말했어요")).get("id").asLong();

        body(accept(answerId, 1));

        Map<String, Object> row = jdbc.queryForMap("select * from point_override");
        assertThat(row).containsEntry("user_id", userId).containsEntry("explanation_answer_id", answerId)
                .containsEntry("core_question_id", coreQuestionId("q1"))
                .containsEntry("question_key", "dev/review/q1").containsEntry("point_index", 1)
                .containsEntry("point_text", "첫째 질문의 둘째 포인트예요")
                .containsEntry("answer_text", "포인트1만 말했어요").containsEntry("grader_comment", "빠졌어요");
        assertThat(((java.sql.Timestamp) row.get("created_at")).toInstant()).isEqualTo(clock.instant());
    }

    @Test
    void 빠진_포인트가_여럿이면_모두_인정해야_통과다() throws Exception {
        long answerId = body(explain("q1", "모르겠어요")).get("id").asLong();

        JsonNode one = body(accept(answerId, 0));
        assertThat(one.get("passed").asBoolean()).isFalse();
        assertThat(one.get("accepted")).hasSize(1);
        // 아직 놓친 복습이다. 일정은 그대로다
        assertThat(one.get("review").get("stage").asInt()).isEqualTo(1);
        assertThat(one.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(2).toString());
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1);
        assertThat(count("review_check_correction")).isZero();

        JsonNode both = body(accept(answerId, 1));
        assertThat(both.get("passed").asBoolean()).isTrue();
        assertThat(both.get("accepted")).hasSize(2);
        assertThat(progress("q1")).containsEntry("stage", 2).containsEntry("misses", 0);
        assertThat(count("point_override")).isEqualTo(2);
    }

    @Test
    void 인정을_되돌리면_다시_놓친_복습이_되고_기록도_지운다() throws Exception {
        long answerId = body(explain("q1", "포인트1만 말했어요")).get("id").asLong();
        body(accept(answerId, 1));

        JsonNode withdrawn = body(withdraw(answerId, 1));

        assertThat(withdrawn.get("passed").asBoolean()).isFalse();
        assertThat(withdrawn.get("accepted")).isEmpty();
        assertThat(withdrawn.get("review").get("stage").asInt()).isEqualTo(1);
        assertThat(withdrawn.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(2).toString());
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("best_stage", 1)
                .containsEntry("misses", 1).containsEntry("due_date", date(DAY0.plusDays(2)));
        assertThat(jdbc.queryForMap("select passed, stage_after from review_check"))
                .containsEntry("passed", false).containsEntry("stage_after", 1);
        assertThat(count("point_override")).isZero();
        assertThat(count("review_check_correction")).isZero();

        // 놓친 질문이라 다음 날 설명으로 다시 묻는다
        nextDays(1);
        JsonNode again = getJson("/api/me/reviews/today").get("items").get(0);
        assertThat(again.get("anchor").asText()).isEqualTo("q1");
        assertThat(again.get("kind").asText()).isEqualTo("EXPLAIN");

        // 되돌린 뒤에 다시 인정할 수 있다
        assertThat(body(accept(answerId, 1)).get("passed").asBoolean()).isTrue();
        assertThat(progress("q1")).containsEntry("stage", 2).containsEntry("misses", 0);
    }

    @Test
    void 두_번_놓친_질문의_인정을_되돌리면_놓친_횟수도_돌아온다() throws Exception {
        body(explain("q1", "모르겠어요"));
        nextDays(1);
        long answerId = body(explain("q1", "포인트1만 말했어요")).get("id").asLong();
        assertThat(progress("q1")).containsEntry("misses", 2);

        assertThat(body(accept(answerId, 1)).get("review").get("relearn").asBoolean()).isFalse();
        assertThat(progress("q1")).containsEntry("misses", 0).containsEntry("stage", 2);

        assertThat(body(withdraw(answerId, 1)).get("review").get("relearn").asBoolean()).isTrue();
        assertThat(progress("q1")).containsEntry("misses", 2).containsEntry("stage", 1);
    }

    @Test
    void 같은_인정이나_되돌리기를_다시_보내도_한_번만_반영한다() throws Exception {
        long answerId = body(explain("q1", "포인트1만 말했어요")).get("id").asLong();

        body(accept(answerId, 1));
        JsonNode again = body(accept(answerId, 1));

        assertThat(again.get("passed").asBoolean()).isTrue();
        assertThat(again.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(count("point_override")).isEqualTo(1);
        assertThat(count("review_check")).isEqualTo(1);
        assertThat(progress("q1")).containsEntry("stage", 2);

        body(withdraw(answerId, 1));
        assertThat(body(withdraw(answerId, 1)).get("passed").asBoolean()).isFalse();
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1);
    }

    @Test
    void 같은_답을_다시_보내면_인정한_것이_반영된_결과를_돌려준다() throws Exception {
        UUID clientId = UUID.randomUUID();
        long answerId = body(explain(clientId, "q1", "포인트1만 말했어요")).get("id").asLong();
        body(accept(answerId, 1));

        JsonNode replay = body(explain(clientId, "q1", "포인트1만 말했어요"));

        assertThat(replay.get("id").asLong()).isEqualTo(answerId);
        assertThat(replay.get("passed").asBoolean()).isTrue();
        assertThat(replay.get("accepted").get(0).asInt()).isEqualTo(1);
    }

    @Test
    void 연습으로_남은_답을_인정하면_기록만_남고_일정은_그대로다() throws Exception {
        body(explain("q1", "모르겠어요"));
        JsonNode practice = body(explain("q1", "포인트1만 말했어요"));
        assertThat(practice.get("review").isNull()).isTrue();

        JsonNode accepted = body(accept(practice.get("id").asLong(), 1));

        // 놓친 질문을 맞힐 때까지 다시 묻는 화면은 이 값으로 통과를 안다
        assertThat(accepted.get("passed").asBoolean()).isTrue();
        assertThat(accepted.get("review").isNull()).isTrue();
        assertThat(count("point_override")).isEqualTo(1);
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1);
        assertThat(jdbc.queryForObject("select passed from review_check", Boolean.class)).isFalse();
    }

    @Test
    void 그_뒤에_같은_질문을_다시_복습했으면_인정은_기록만_남긴다() throws Exception {
        long answerId = body(explain("q1", "포인트1만 말했어요")).get("id").asLong();
        nextDays(1);
        body(explain("q1", "전부"));
        assertThat(progress("q1")).containsEntry("stage", 2).containsEntry("due_date", date(DAY0.plusDays(4)));

        JsonNode accepted = body(accept(answerId, 1));

        assertThat(accepted.get("passed").asBoolean()).isTrue();
        assertThat(accepted.get("review").isNull()).isTrue();
        assertThat(count("point_override")).isEqualTo(1);
        assertThat(count("review_check_correction")).isZero();
        assertThat(progress("q1")).containsEntry("stage", 2).containsEntry("due_date", date(DAY0.plusDays(4)));
    }

    @Test
    void 인정으로_통과한_뒤에_다시_복습했으면_되돌릴_수_없다() throws Exception {
        long answerId = body(explain("q1", "포인트1만 말했어요")).get("id").asLong();
        body(accept(answerId, 1));
        nextDays(2);
        // 둘째 복습은 아직 안 푼 문제로 확인한다
        JsonNode item = getJson("/api/me/reviews/today").get("items").get(0);
        body(submitProblem(item.get("problem").get("questionVersionId").asLong(), "REVIEW"));
        assertThat(progress("q1")).containsEntry("stage", 3);

        withdraw(answerId, 1).andExpect(status().isConflict());

        assertThat(count("point_override")).isEqualTo(1);
        assertThat(progress("q1")).containsEntry("stage", 3);
        assertThat(jdbc.queryForObject("select passed from review_check where explanation_answer_id = ?",
                Boolean.class, answerId)).isTrue();
    }

    @Test
    void 졸업_확인에서_인정하면_졸업하고_되돌리면_레슨의_기록까지_돌아온다() throws Exception {
        // 질문이 하나뿐인 레슨. 그 질문이 졸업하면 레슨이 장기 기억이 된다
        importer.importYaml("solo.yaml", """
                subject: {key: dev, name: 개발자 면접}
                lesson: {key: solo, title: 질문이 하나인 레슨, unit: 시험, order: 2}
                concepts:
                  - {key: core, name: 질문이 하나인 개념}
                coreQuestions:
                  - key: q1
                    text: 하나뿐인 질문은 무엇인가요?
                    answer: 하나뿐인 질문의 모범 답이에요.
                    points: [첫 포인트예요, 둘째 포인트예요]
                questions:
                  - key: p1
                    concept: core
                    coreQuestion: q1
                    type: multiple_choice
                    status: reviewed
                    difficulty: 1
                    body: 하나뿐인 질문의 문제
                    choices: [맞는 답, 틀린 답]
                    answer: 1
                    explanation: 해설
                """);
        long solo = jdbc.queryForObject("select id from core_question where external_key = 'dev/solo/q1'", Long.class);
        learn("dev/solo/p1");
        for (int gap : new int[] {1, 2, 4}) {
            nextDays(gap);
            body(explain(UUID.randomUUID(), solo, "전부"));
        }
        nextDays(11);
        JsonNode missed = body(explain(UUID.randomUUID(), solo, "포인트1만 말했어요"));
        assertThat(missed.get("review").get("stage").asInt()).isEqualTo(3);
        assertThat(soloLesson()).containsEntry("stage", 2).containsEntry("best_stage", 3);

        JsonNode graduated = body(accept(missed.get("id").asLong(), 1));
        assertThat(graduated.get("review").get("graduated").asBoolean()).isTrue();
        assertThat(graduated.get("review").get("dueDate").isNull()).isTrue();
        assertThat(graduated.get("record").get("before").asInt()).isEqualTo(3);
        assertThat(graduated.get("record").get("after").asInt()).isEqualTo(4);
        assertThat(progress(solo)).containsEntry("stage", 5).containsEntry("best_stage", 5);
        assertThat(progress(solo).get("graduated_at")).isNotNull();
        assertThat(soloLesson()).containsEntry("stage", 4).containsEntry("best_stage", 4);
        assertThat(soloLesson().get("graduated_at")).isNotNull();

        JsonNode withdrawn = body(withdraw(missed.get("id").asLong(), 1));
        assertThat(withdrawn.get("review").get("graduated").asBoolean()).isFalse();
        assertThat(withdrawn.get("record").isNull()).isTrue();
        assertThat(progress(solo)).containsEntry("stage", 3).containsEntry("best_stage", 4)
                .containsEntry("graduated_at", null).containsEntry("due_date", date(DAY0.plusDays(20)));
        assertThat(soloLesson()).containsEntry("stage", 2).containsEntry("best_stage", 3)
                .containsEntry("graduated_at", null).containsEntry("due_date", date(DAY0.plusDays(20)));
    }

    @Test
    void 바로잡을_판정이_없으면_거부한다() throws Exception {
        JsonNode graded = body(explain("q1", "포인트1만 말했어요"));
        long answerId = graded.get("id").asLong();

        // 이미 말했다고 판정된 포인트, 없는 포인트, 없는 답
        accept(answerId, 0).andExpect(status().isConflict());
        accept(answerId, 2).andExpect(status().isNotFound());
        accept(answerId + 100, 0).andExpect(status().isNotFound());
        // 다른 사용자의 답
        long other = createUser("other");
        mvc.perform(put(overrideUrl(answerId, 1)).header("X-Dev-User-Id", other).with(csrf()))
                .andExpect(status().isNotFound());
        // 스스로 체크한 답
        String selfBody = """
                {"clientSubmissionId": "%s", "coreQuestionId": %d, "selfChecks": [true, false]}
                """.formatted(UUID.randomUUID(), coreQuestionId("q1"));
        long selfId = body(postExplanation(selfBody)).get("id").asLong();
        accept(selfId, 1).andExpect(status().isConflict());

        assertThat(count("point_override")).isZero();
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1);
    }

    private void nextDays(int days) {
        clock.advance(Duration.ofDays(days));
    }

    /** 배운 날에 그 질문의 문제를 맞힌다 */
    private void learn(String questionKey) throws Exception {
        long versionId = jdbc.queryForObject("select current_version_id from question where external_key = ?",
                Long.class, questionKey);
        body(submitProblem(versionId, "LESSON"));
    }

    private ResultActions submitProblem(long versionId, String mode) throws Exception {
        String body = """
                {"clientSubmissionId": "%s", "questionVersionId": %d, "selected": "1", "mode": "%s"}
                """.formatted(UUID.randomUUID(), versionId, mode);
        return mvc.perform(post("/api/submissions").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions explain(String coreKey, String answer) throws Exception {
        return explain(UUID.randomUUID(), coreKey, answer);
    }

    private ResultActions explain(UUID clientId, String coreKey, String answer) throws Exception {
        return explain(clientId, coreQuestionId(coreKey), answer);
    }

    private ResultActions explain(UUID clientId, long coreQuestionId, String answer) throws Exception {
        return postExplanation(json.writeValueAsString(Map.of(
                "clientSubmissionId", clientId, "coreQuestionId", coreQuestionId, "answer", answer)));
    }

    private ResultActions postExplanation(String body) throws Exception {
        return mvc.perform(post("/api/me/reviews/explanations").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions accept(long answerId, int pointIndex) throws Exception {
        return mvc.perform(put(overrideUrl(answerId, pointIndex)).header("X-Dev-User-Id", userId).with(csrf()));
    }

    private ResultActions withdraw(long answerId, int pointIndex) throws Exception {
        return mvc.perform(delete(overrideUrl(answerId, pointIndex)).header("X-Dev-User-Id", userId).with(csrf()));
    }

    private static String overrideUrl(long answerId, int pointIndex) {
        return "/api/me/reviews/explanations/" + answerId + "/points/" + pointIndex + "/override";
    }

    private JsonNode body(ResultActions result) throws Exception {
        String content = result.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        return json.readTree(content);
    }

    private JsonNode getJson(String url) throws Exception {
        return body(mvc.perform(get(url).header("X-Dev-User-Id", userId)));
    }

    private long coreQuestionId(String coreKey) {
        return jdbc.queryForObject("select id from core_question where external_key = ?", Long.class,
                "dev/review/" + coreKey);
    }

    private Map<String, Object> progress(String coreKey) {
        return progress(coreQuestionId(coreKey));
    }

    private Map<String, Object> progress(long coreQuestionId) {
        return jdbc.queryForMap("""
                select stage, best_stage, misses, due_date, graduated_at
                from core_question_progress where user_id = ? and core_question_id = ?
                """, userId, coreQuestionId);
    }

    /** 질문이 하나인 레슨(dev/solo)의 개념 단위 진행 상태 */
    private Map<String, Object> soloLesson() {
        return jdbc.queryForMap("""
                select p.stage, p.best_stage, p.due_date, p.graduated_at
                from concept_progress p join concept c on c.id = p.concept_id
                where p.user_id = ? and c.external_key = 'dev/solo/core'
                """, userId);
    }

    private static java.sql.Date date(LocalDate date) {
        return java.sql.Date.valueOf(date);
    }

    private int count(String table) {
        return jdbc.queryForObject("select count(*) from " + table, Integer.class);
    }
}

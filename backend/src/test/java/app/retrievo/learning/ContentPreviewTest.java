package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.content.ContentImporter;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 관리자의 콘텐츠 둘러보기. 운영자(사용자 id 1)는 아무것도 배우지 않았어도 모든 질문과 문제를 열어 풀어 볼 수 있고,
 * 풀어 본 것은 어디에도 남지 않는다. 문제 파일은 content/review.yaml이다
 */
@TestPropertySource(properties = "retrievo.admin.user-ids=1")
class ContentPreviewTest extends IntegrationTest {

    /** 풀어 봐도 행이 생기면 안 되는 표 */
    private static final List<String> RECORDS = List.of("answer_submission", "explanation_answer", "review_check",
            "core_question_progress", "concept_progress", "grading_incident", "delayed_check");

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    long admin;
    long userId;

    @BeforeEach
    void setUp() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
        admin = createUser("admin");
        userId = createUser("tester");
        assertThat(admin).isEqualTo(1);
    }

    @Test
    void 배우지_않았어도_모든_질문과_문제를_정답까지_본다() throws Exception {
        // 꺼진 질문과 숨긴 문제도 보인다
        jdbc.update("update core_question set active = false where external_key = 'dev/review/q2'");
        jdbc.update("update question set status = 'HIDDEN' where external_key = 'dev/review/a2'");

        JsonNode lessons = body(mvc.perform(get("/api/admin/content").header("X-Dev-User-Id", admin)));
        assertThat(lessons).hasSize(1);
        JsonNode lesson = lessons.get(0);
        assertThat(lesson.get("key").asText()).isEqualTo("dev/review");
        assertThat(lesson.get("slug").asText()).isEqualTo("review");

        JsonNode q1 = find(lesson.get("coreQuestions"), "dev/review/q1");
        assertThat(q1.get("anchor").asText()).isEqualTo("q1");
        assertThat(q1.get("points")).isNotEmpty();
        assertThat(q1.get("blanks")).isNotEmpty();
        assertThat(q1.get("answer").asText()).isNotBlank();
        assertThat(q1.get("active").asBoolean()).isTrue();
        assertThat(find(lesson.get("coreQuestions"), "dev/review/q2").get("active").asBoolean()).isFalse();
        assertThat(find(lesson.get("coreQuestions"), "dev/review/q3").get("points").isNull()).isTrue();

        JsonNode a1 = find(lesson.get("problems"), "dev/review/a1");
        assertThat(a1.get("coreQuestionKey").asText()).isEqualTo("dev/review/q1");
        assertThat(a1.get("answer").asText()).isNotBlank();
        assertThat(a1.get("concept").asText()).isEqualTo("복습 시험용 개념");
        assertThat(a1.get("difficulty").asInt()).isEqualTo(1);
        assertThat(a1.get("versionNo").asInt()).isEqualTo(1);
        assertThat(lesson.get("concepts")).hasSize(1);
        assertThat(lesson.get("hasBody").asBoolean()).isFalse();
        assertThat(a1.get("explanation").asText()).isNotBlank();
        assertThat(a1.get("questionVersionId").asLong()).isEqualTo(versionId("a1"));
        assertThat(find(lesson.get("problems"), "dev/review/a2").get("status").asText()).isEqualTo("HIDDEN");
        int count = jdbc.queryForObject("select count(*) from question", Integer.class);
        assertThat(lesson.get("problems")).hasSize(count);
    }

    @Test
    void 문제를_풀어_보면_채점만_하고_아무것도_남기지_않는다() throws Exception {
        String right = jdbc.queryForObject("select answer from question_version where id = ?", String.class,
                versionId("a1"));
        JsonNode result = body(answer(admin, versionId("a1"), right));
        assertThat(result.get("correct").asBoolean()).isTrue();
        assertThat(result.get("explanation").asText()).isNotBlank();
        assertThat(result.get("submissionId").asLong()).isZero();
        assertThat(result.get("review").isNull()).isTrue();

        // 숨긴 문제도 풀어 본다
        jdbc.update("update question set status = 'HIDDEN' where external_key = 'dev/review/a2'");
        answer(admin, versionId("a2"), "1").andExpect(status().isOk());

        answer(admin, versionId("a1"), "99").andExpect(status().isBadRequest());
        answer(admin, 999999, "1").andExpect(status().isNotFound());
        assertNothingRecorded();
    }

    @Test
    void 핵심_질문에_답해_보면_채점만_하고_아무것도_남기지_않는다() throws Exception {
        long q1 = coreId("q1");

        JsonNode graded = body(explain(admin, q1, "\"answer\": \"포인트1만 말했어요\""));
        assertThat(graded.get("method").asText()).isEqualTo("AI");
        assertThat(graded.get("passed").asBoolean()).isFalse();
        assertThat(graded.get("points").get(0).get("included").asBoolean()).isTrue();
        assertThat(graded.get("modelAnswer").asText()).isNotBlank();
        assertThat(graded.get("anchor").asText()).isEqualTo("q1");
        assertThat(graded.get("review").isNull()).isTrue();
        assertThat(grader.calls()).isEqualTo(1);
        // 답은 남기지 않고, 채점 모델이 쓴 토큰만 남겨 운영 지표의 채점 비용에 넣는다
        assertThat(jdbc.queryForMap("select * from preview_grading")).containsEntry("user_id", admin)
                .containsEntry("core_question_id", q1).containsEntry("input_tokens", 100)
                .containsEntry("output_tokens", 20);
        JsonNode grading = body(mvc.perform(get("/api/admin/metrics").header("X-Dev-User-Id", admin))).get("grading");
        assertThat(grading.get("inputTokens").asLong()).isEqualTo(100);
        assertThat(grading.get("today").asLong()).isEqualTo(1);

        int points = graded.get("points").size();
        JsonNode self = body(explain(admin, q1, "\"selfChecks\": " + "[" + "true,".repeat(points - 1) + "true]"));
        assertThat(self.get("method").asText()).isEqualTo("SELF");
        assertThat(self.get("passed").asBoolean()).isTrue();

        JsonNode blank = body(explain(admin, q1, "\"blankInputs\": [[\"첫\"], [\"틀린 말\"]], \"blankHints\": [1, 0]"));
        assertThat(blank.get("method").asText()).isEqualTo("BLANK");
        // 첫 힌트까지는 봐도 맞힌 줄이다
        assertThat(blank.get("points").get(0).get("included").asBoolean()).isTrue();
        assertThat(blank.get("points").get(1).get("included").asBoolean()).isFalse();

        // 채점 모델을 부를 수 없어도 사고 기록을 남기지 않는다
        grader.fail();
        explain(admin, q1, "\"answer\": \"포인트1\"").andExpect(status().isServiceUnavailable());
        grader.reset();

        // 포인트가 없는 질문, 없는 질문
        explain(admin, coreId("q3"), "\"answer\": \"답\"").andExpect(status().isConflict());
        explain(admin, 999999, "\"answer\": \"답\"").andExpect(status().isNotFound());
        assertNothingRecorded();
        // 스스로 체크, 빈칸, 채점 실패는 비용이 없다
        assertThat(jdbc.queryForObject("select count(*) from preview_grading", Integer.class)).isEqualTo(1);
    }

    @Test
    void 관리자가_아니면_없는_주소다() throws Exception {
        mvc.perform(get("/api/admin/content").header("X-Dev-User-Id", userId)).andExpect(status().isNotFound());
        mvc.perform(get("/api/admin/content")).andExpect(status().isNotFound());
        answer(userId, versionId("a1"), "1").andExpect(status().isNotFound());
        explain(userId, coreId("q1"), "\"answer\": \"전부\"").andExpect(status().isNotFound());
        // 잘못된 본문을 보내도 주소가 있다는 것이 드러나지 않는다
        mvc.perform(post("/api/admin/content/answers").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{")).andExpect(status().isNotFound());
        assertThat(grader.calls()).isZero();

        // 관리자라도 메서드가 다르면 405, 본문이 잘못되면 400
        mvc.perform(post("/api/admin/content").header("X-Dev-User-Id", admin).with(csrf()))
                .andExpect(status().isMethodNotAllowed());
        mvc.perform(post("/api/admin/content/answers").header("X-Dev-User-Id", admin).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{")).andExpect(status().isBadRequest());
    }

    private void assertNothingRecorded() {
        for (String table : RECORDS) {
            assertThat(jdbc.queryForObject("select count(*) from " + table, Integer.class)).as(table).isZero();
        }
    }

    private long versionId(String key) {
        return jdbc.queryForObject("select current_version_id from question where external_key = ?", Long.class,
                "dev/review/" + key);
    }

    private long coreId(String key) {
        return jdbc.queryForObject("select id from core_question where external_key = ?", Long.class,
                "dev/review/" + key);
    }

    private ResultActions answer(long as, long versionId, String selected) throws Exception {
        return mvc.perform(post("/api/admin/content/answers").header("X-Dev-User-Id", as).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"questionVersionId\": %d, \"selected\": \"%s\"}".formatted(versionId, selected)));
    }

    private ResultActions explain(long as, long coreQuestionId, String fields) throws Exception {
        return mvc.perform(post("/api/admin/content/explanations").header("X-Dev-User-Id", as).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"clientSubmissionId\": \"%s\", \"coreQuestionId\": %d, %s}"
                        .formatted(UUID.randomUUID(), coreQuestionId, fields)));
    }

    private JsonNode find(JsonNode list, String key) {
        for (JsonNode node : list) {
            if (node.get("key").asText().equals(key)) {
                return node;
            }
        }
        throw new AssertionError("없는 키: " + key);
    }

    private JsonNode body(ResultActions actions) throws Exception {
        return json.readTree(actions.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8));
    }
}

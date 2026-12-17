package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.content.ContentImporter;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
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
 * 출시에 필요한 두 가지: 계정 삭제(학습 기록까지 모두 지운다)와 로그인 없이 둘러보기(채점만 하고 저장하지 않는다).
 * 문제 파일은 content/review.yaml. 모든 객관식의 정답은 1번이다.
 */
class AccountAndTryTest extends IntegrationTest {

    /** 사용자를 가리키는 학습 기록 표. 계정을 지우면 모두 비어야 한다 */
    private static final List<String> USER_TABLES = List.of(
            "answer_submission", "concept_progress", "delayed_check", "core_question_progress",
            "explanation_answer", "review_check", "point_override", "grading_incident", "user_identity", "user_visit", "study_time",
            "card_mark");

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    @BeforeEach
    void importContent() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
    }

    @Test
    void 계정을_지우면_학습_기록까지_모두_지우고_다른_사용자의_기록은_남긴다() throws Exception {
        long me = createUser("지울사람");
        long other = createUser("남을사람");
        jdbc.update("insert into user_identity (user_id, provider, provider_user_id) values (?, 'KAKAO', '1')", me);
        for (long user : List.of(me, other)) {
            learn(user, "a1");
        }
        clock.advance(Duration.ofDays(1));
        JsonNode missed = body(explain(me, "q1", "포인트1만 말했어요"));
        // 판정을 바로잡던 기능은 없앴지만 그때의 기록은 표에 남아 있다. 계정을 지우면 함께 지운다
        jdbc.update("""
                insert into point_override
                    (user_id, explanation_answer_id, core_question_id, question_key, point_index, point_text,
                     answer_text, grader_comment, created_at)
                select user_id, id, core_question_id, 'dev/review/q1', 1, '포인트', '답', '빠졌어요', now()
                from explanation_answer where id = ?
                """, missed.get("id").asLong());
        jdbc.update("""
                insert into review_check_correction
                    (review_check_id, stage, best_stage, misses, due_date, lesson_before, created_at)
                select id, 1, 1, 1, due_date, '[]'::jsonb, now() from review_check where explanation_answer_id = ?
                """, missed.get("id").asLong());
        assertThat(rows("point_override", me)).isEqualTo(1);
        grader.fail();
        explain(me, "q1", "포인트1");
        grader.reset();
        assertThat(rows("grading_incident", me)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from review_check_correction", Integer.class)).isEqualTo(1);
        mvc.perform(get("/api/me/home").header("X-Dev-User-Id", me)).andExpect(status().isOk());
        assertThat(rows("user_visit", me)).isEqualTo(1);
        mvc.perform(post("/api/me/study-time").header("X-Dev-User-Id", me).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"seconds\": 30}")).andExpect(status().isNoContent());
        assertThat(rows("study_time", me)).isEqualTo(1);
        long marked = jdbc.queryForObject("select core_question_id from core_question_progress where user_id = ? limit 1",
                Long.class, me);
        mvc.perform(put("/api/me/cards/" + marked + "/mark").header("X-Dev-User-Id", me).with(csrf()))
                .andExpect(status().isNoContent());
        assertThat(rows("card_mark", me)).isEqualTo(1);

        mvc.perform(delete("/api/me").header("X-Dev-User-Id", me).with(csrf()))
                .andExpect(status().isNoContent());

        for (String table : USER_TABLES) {
            assertThat(rows(table, me)).as(table).isZero();
        }
        assertThat(jdbc.queryForObject("select count(*) from review_check_correction", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from users where id = ?", Integer.class, me)).isZero();
        assertThat(rows("answer_submission", other)).isEqualTo(1);
        assertThat(rows("core_question_progress", other)).isEqualTo(1);
        mvc.perform(get("/api/me").header("X-Dev-User-Id", me)).andExpect(status().isUnauthorized());
    }

    @Test
    void 계정_삭제는_로그인해야_하고_CSRF_토큰이_필요하다() throws Exception {
        long me = createUser("지울사람");

        mvc.perform(delete("/api/me").with(csrf())).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/me").header("X-Dev-User-Id", me)).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("select count(*) from users where id = ?", Integer.class, me)).isEqualTo(1);
    }

    @Test
    void 둘러보기는_로그인_없이_배운_날_문제를_채점하고_아무것도_저장하지_않는다() throws Exception {
        long versionId = version("a1");

        tryAnswer(versionId, "2").andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.answer").value("1"))
                .andExpect(jsonPath("$.explanation").value("해설"));
        tryAnswer(versionId, "1").andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.submissionId").value(0));

        assertThat(jdbc.queryForObject("select count(*) from answer_submission", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from users", Integer.class)).isZero();
    }

    @Test
    void 둘러보기는_복습에만_쓰는_문제의_정답을_내주지_않는다() throws Exception {
        long reviewOnly = jdbc.queryForObject("""
                select current_version_id from question
                where external_key like 'dev/review/%' and not lesson_day
                order by id limit 1
                """, Long.class);

        tryAnswer(reviewOnly, "1").andExpect(status().isNotFound());
        tryAnswer(version("a1"), "9").andExpect(status().isBadRequest());
    }

    private ResultActions tryAnswer(long versionId, String selected) throws Exception {
        return mvc.perform(post("/api/try/answers").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("questionVersionId", versionId, "selected", selected))));
    }

    private void learn(long userId, String questionKey) throws Exception {
        String body = """
                {"clientSubmissionId": "%s", "questionVersionId": %d, "selected": "1", "mode": "LESSON"}
                """.formatted(UUID.randomUUID(), version(questionKey));
        body(mvc.perform(post("/api/submissions").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body)));
    }

    private ResultActions explain(long userId, String coreKey, String answer) throws Exception {
        long coreQuestionId = jdbc.queryForObject("select id from core_question where external_key = ?",
                Long.class, "dev/review/" + coreKey);
        return mvc.perform(post("/api/me/reviews/explanations").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                        "clientSubmissionId", UUID.randomUUID(), "coreQuestionId", coreQuestionId,
                        "answer", answer))));
    }

    private long version(String questionKey) {
        return jdbc.queryForObject("select current_version_id from question where external_key = ?",
                Long.class, "dev/review/" + questionKey);
    }

    private int rows(String table, long userId) {
        return jdbc.queryForObject("select count(*) from " + table + " where user_id = ?", Integer.class, userId);
    }

    private JsonNode body(ResultActions result) throws Exception {
        String content = result.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        return json.readTree(content);
    }
}

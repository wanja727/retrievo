package app.retrievo.plan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.content.ContentImporter;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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
 * 요금제 권한. 무료 제한을 켜고(enforce), 과정마다 레슨 하나만 무료로, 하루 채점은 무료 1번으로 둔다.
 * 과정 "시험"에는 review(1번째, 무료 범위)와 review-paid(2번째, 유료 범위) 두 레슨이 있다.
 * 시작은 2026-11-17 10:00 KST. 모든 객관식의 정답은 1번이다.
 */
@TestPropertySource(properties = {
        "retrievo.plans.enforce=true",
        "retrievo.plans.free-lessons-per-unit=1",
        "retrievo.plans.free-daily-grading=1"})
class PlanAccessTest extends IntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    @Autowired
    Plans plans;

    long userId;

    @BeforeEach
    void setUp() throws Exception {
        for (String file : List.of("review.yaml", "review-paid.yaml")) {
            importer.importYaml(file,
                    new ClassPathResource("content/" + file).getContentAsString(StandardCharsets.UTF_8));
        }
        userId = createUser("tester");
    }

    @Test
    void 이용권이_없으면_무료다() throws Exception {
        getJson("/api/me/plan")
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.enforced").value(true))
                .andExpect(jsonPath("$.full").value(false))
                .andExpect(jsonPath("$.freeLessonsPerUnit").value(1))
                .andExpect(jsonPath("$.dailyGrading").value(1));
    }

    @Test
    void 무료는_범위_밖_레슨의_당일_문제를_풀어도_복습_일정을_잡지_않는다() throws Exception {
        learn("review/a1");
        learn("review-paid/x1");

        assertThat(scheduled("review/q1")).isTrue();
        assertThat(scheduled("review-paid/p1")).isFalse();
    }

    @Test
    void 구독이_끝나면_범위_밖_복습은_멈추고_다시_구독하면_이어진다() throws Exception {
        plans.grantManually(userId, 2, "테스트");
        learn("review/a1");
        learn("review-paid/x1");
        clock.advance(Duration.ofDays(1));
        assertThat(todayQuestions()).containsExactlyInAnyOrder("q1", "p1");

        clock.advance(Duration.ofDays(2));
        getJson("/api/me/plan").andExpect(jsonPath("$.plan").value("FREE"));
        assertThat(todayQuestions()).containsExactly("q1");
        getJson("/api/me/home").andExpect(jsonPath("$.checksTotal").value(1));
        submitReview("review-paid/x2").andExpect(status().isConflict());
        explain("review-paid/p1").andExpect(status().isForbidden());
        assertThat(scheduled("review-paid/p1")).as("일정은 지우지 않는다").isTrue();

        plans.grantManually(userId, 30, "다시 구독");
        assertThat(todayQuestions()).containsExactlyInAnyOrder("q1", "p1");
    }

    @Test
    void 이용권이_있으면_모든_레슨을_복습하고_채점_한도가_크다() throws Exception {
        plans.grantManually(userId, 30, "테스터");

        getJson("/api/me/plan")
                .andExpect(jsonPath("$.plan").value("GRANT"))
                .andExpect(jsonPath("$.full").value(true))
                .andExpect(jsonPath("$.dailyGrading").value(60));
        learn("review-paid/x1");
        assertThat(scheduled("review-paid/p1")).isTrue();
    }

    @Test
    void 무료는_하루_채점_한도가_작다() throws Exception {
        learn("review/a1");
        clock.advance(Duration.ofDays(1));

        explain("review/q1").andExpect(status().isOk());
        explain("review/q1").andExpect(status().isTooManyRequests());
    }

    @Test
    void 기간이_끝났거나_취소된_이용권은_세지_않는다() throws Exception {
        Timestamp start = Timestamp.from(START.minus(Duration.ofDays(40)));
        jdbc.update("""
                insert into plan_grant (user_id, plan, source, starts_at, expires_at)
                values (?, 'MONTHLY', 'PLAY', ?, ?)
                """, userId, start, Timestamp.from(START.minus(Duration.ofDays(10))));
        jdbc.update("""
                insert into plan_grant (user_id, plan, source, starts_at, expires_at, revoked_at)
                values (?, 'YEARLY', 'PLAY', ?, ?, ?)
                """, userId, start, Timestamp.from(START.plus(Duration.ofDays(300))), Timestamp.from(START));

        getJson("/api/me/plan").andExpect(jsonPath("$.plan").value("FREE"));
    }

    @Test
    void 계정을_지우면_이용권도_지운다() throws Exception {
        plans.grantManually(userId, 30, "테스터");

        mvc.perform(delete("/api/me").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isNoContent());

        assertThat(jdbc.queryForObject("select count(*) from plan_grant", Integer.class)).isZero();
    }

    private void learn(String questionKey) throws Exception {
        submit(questionKey, "LESSON").andExpect(status().isOk());
    }

    private ResultActions submitReview(String questionKey) throws Exception {
        return submit(questionKey, "REVIEW");
    }

    private ResultActions submit(String questionKey, String mode) throws Exception {
        long versionId = jdbc.queryForObject("select current_version_id from question where external_key = ?",
                Long.class, "dev/" + questionKey);
        return mvc.perform(post("/api/submissions").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("clientSubmissionId", UUID.randomUUID(),
                        "questionVersionId", versionId, "selected", "1", "mode", mode))));
    }

    private ResultActions explain(String coreKey) throws Exception {
        return mvc.perform(post("/api/me/reviews/explanations").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("clientSubmissionId", UUID.randomUUID(),
                        "coreQuestionId", coreQuestionId(coreKey), "answer", "전부 말했어요"))));
    }

    private List<String> todayQuestions() throws Exception {
        JsonNode body = json.readTree(getJson("/api/me/reviews/today").andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8));
        List<String> keys = new ArrayList<>();
        for (JsonNode item : body.get("items")) {
            keys.add(jdbc.queryForObject("select external_key from core_question where id = ?", String.class,
                    item.get("coreQuestionId").asLong()).replaceAll(".*/", ""));
        }
        return keys;
    }

    private ResultActions getJson(String url) throws Exception {
        return mvc.perform(get(url).header("X-Dev-User-Id", userId)).andExpect(status().isOk());
    }

    private long coreQuestionId(String coreKey) {
        return jdbc.queryForObject("select id from core_question where external_key = ?", Long.class,
                "dev/" + coreKey);
    }

    private boolean scheduled(String coreKey) {
        return jdbc.queryForObject("""
                select exists (select 1 from core_question_progress where user_id = ? and core_question_id = ?)
                """, Boolean.class, userId, coreQuestionId(coreKey));
    }
}

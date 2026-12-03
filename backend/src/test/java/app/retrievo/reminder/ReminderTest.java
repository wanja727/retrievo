package app.retrievo.reminder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.content.ContentImporter;
import app.retrievo.support.FakePushSender;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Duration;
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
 * 복습 알림: 누구에게 보내는지, 하루에 한 번만 보내는지, 부른 쪽을 확인하는지, 없는 구독을 지우는지, 계정을 지우면 함께 지우는지.
 * 시작 시각은 2026-11-17 10:00 KST. 문제 파일(content/review.yaml)의 a1을 맞히면 핵심 질문 q1이 다음 날 복습으로 잡힌다.
 * 푸시 서비스는 부르지 않는다 ({@link FakePushSender})
 */
class ReminderTest extends IntegrationTest {

    private static final String SCHEDULER = "Bearer scheduler-ok";
    private static final String PHONE = "https://fcm.googleapis.com/fcm/send/phone";
    private static final String LAPTOP = "https://updates.push.services.mozilla.com/wpush/v2/laptop";

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    long userId;
    String p256dh;

    @BeforeEach
    void setUp() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
        userId = createUser("알림받는사람");
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        p256dh = WebPushCrypto.encode(WebPushCrypto.point((ECPublicKey) generator.generateKeyPair().getPublic()));
    }

    @Test
    void 복습할_질문이_있는_날_고른_시각에_한_번만_보내고_내용에_개인정보를_넣지_않는다() throws Exception {
        learn(userId);
        turnOn(userId, 20, PHONE);

        // 배운 날 저녁: 복습은 내일부터라 보낼 것이 없다
        at(0, 20);
        assertThat(send().get("notified").asInt()).isZero();
        assertThat(push.sent).isEmpty();

        // 다음 날: 고른 시각 전에는 보내지 않는다
        at(1, 19);
        send();
        assertThat(push.sent).isEmpty();

        at(1, 20);
        JsonNode outcome = send();
        assertThat(outcome.get("considered").asInt()).isEqualTo(1);
        assertThat(outcome.get("notified").asInt()).isEqualTo(1);
        assertThat(push.sent).hasSize(1);
        assertThat(push.sent.get(0).endpoint()).isEqualTo(PHONE);
        JsonNode note = json.readTree(push.sent.get(0).payload());
        // 문구는 날마다 바뀐다 (ReminderCopyTest). 어느 문구든 질문 수와 처음 나올 레슨의 제목이 들어간다
        String words = note.get("title").asText() + " " + note.get("body").asText();
        assertThat(words).contains("1개").contains("복습 시험용 레슨");
        assertThat(note.get("url").asText()).isEqualTo("/check");
        assertThat(push.sent.get(0).payload()).doesNotContain("알림받는사람").doesNotContain("첫째 질문");

        // 같은 시각에 다시 불려도, 한 시간 뒤에 불려도 두 번 보내지 않는다
        send();
        at(1, 21);
        send();
        assertThat(push.sent).hasSize(1);

        // 복습하지 않고 넘긴 다음 날에는 다시 보낸다
        at(2, 20);
        send();
        assertThat(push.sent).hasSize(2);
    }

    @Test
    void 오늘_이미_복습한_사람과_알림을_끈_사람에게는_보내지_않는다() throws Exception {
        long reviewed = userId;
        long off = createUser("끈사람");
        long noDevice = createUser("구독없는사람");
        for (long user : new long[] {reviewed, off, noDevice}) {
            learn(user);
        }
        turnOn(reviewed, 20, PHONE);
        turnOn(off, 20, LAPTOP);
        saveSetting(off, false, 20).andExpect(status().isOk());
        saveSetting(noDevice, true, 20).andExpect(status().isOk());

        at(1, 19);
        review(reviewed);
        at(1, 20);
        JsonNode outcome = send();

        // 끈 사람과 구독한 브라우저가 없는 사람은 대상에서 빠지고, 복습한 사람은 대상이지만 보내지 않는다
        assertThat(outcome.get("considered").asInt()).isEqualTo(1);
        assertThat(outcome.get("notified").asInt()).isZero();
        assertThat(push.sent).isEmpty();
    }

    @Test
    void 정각_호출을_놓쳐도_두_시간_안에는_보내고_더_늦으면_그날은_보내지_않는다() throws Exception {
        long late = createUser("늦게받는사람");
        learn(userId);
        learn(late);
        turnOn(userId, 20, PHONE);
        turnOn(late, 18, LAPTOP);

        at(1, 22);
        send();

        assertThat(push.sent).extracting(FakePushSender.Sent::endpoint).containsExactly(PHONE);
    }

    @Test
    void 받는_시각은_30분_단위로_고르고_그_시각의_호출부터_보낸다() throws Exception {
        learn(userId);
        saveSetting(userId, true, 20, 15).andExpect(status().isBadRequest());
        saveSetting(userId, true, 20, 60).andExpect(status().isBadRequest());
        subscribe(userId, PHONE).andExpect(status().isNoContent());
        saveSetting(userId, true, 20, 30).andExpect(status().isOk());
        mvc.perform(get("/api/me/reminder").header("X-Dev-User-Id", userId))
                .andExpect(jsonPath("$.hour").value(20))
                .andExpect(jsonPath("$.minute").value(30));

        // 8시 30분으로 고른 사람은 8시 정각의 호출에는 받지 않는다
        at(1, 20);
        send();
        assertThat(push.sent).isEmpty();

        at(1, 20, 30);
        send();
        assertThat(push.sent).hasSize(1);

        // 분을 보내지 않는 옛 화면은 정각으로 저장한다
        saveSetting(userId, true, 9).andExpect(status().isOk());
        mvc.perform(get("/api/me/reminder").header("X-Dev-User-Id", userId))
                .andExpect(jsonPath("$.hour").value(9))
                .andExpect(jsonPath("$.minute").value(0));
    }

    @Test
    void 고른_시각이_30분_전에_지났어도_오늘은_보내지_않는다() throws Exception {
        learn(userId);
        at(1, 20, 30);
        subscribe(userId, PHONE).andExpect(status().isNoContent());
        saveSetting(userId, true, 20, 30).andExpect(status().isOk());
        send();
        at(1, 21);
        send();
        assertThat(push.sent).isEmpty();

        at(2, 20, 30);
        send();
        assertThat(push.sent).hasSize(1);
    }

    @Test
    void 아직_오지_않은_30분_뒤를_고르면_오늘_보낸다() throws Exception {
        learn(userId);
        at(1, 21);
        subscribe(userId, PHONE).andExpect(status().isNoContent());
        saveSetting(userId, true, 21, 30).andExpect(status().isOk());
        send();
        assertThat(push.sent).isEmpty();

        at(1, 21, 30);
        send();
        assertThat(push.sent).hasSize(1);
    }

    @Test
    void 고른_시각이_오늘_이미_지났으면_내일부터_보낸다() throws Exception {
        learn(userId);
        at(1, 21);
        turnOn(userId, 20, PHONE);

        at(1, 22);
        send();
        assertThat(push.sent).isEmpty();

        at(2, 20);
        send();
        assertThat(push.sent).hasSize(1);
    }

    @Test
    void 발송은_확인된_호출만_받고_CSRF_토큰은_요구하지_않는다() throws Exception {
        learn(userId);
        turnOn(userId, 20, PHONE);
        at(1, 20);

        mvc.perform(post("/api/reminders/send")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/reminders/send").header("Authorization", "Bearer someone-else"))
                .andExpect(status().isUnauthorized());
        // 로그인한 사용자도 부를 수 없다
        mvc.perform(post("/api/reminders/send").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isUnauthorized());
        assertThat(push.sent).isEmpty();

        mvc.perform(post("/api/reminders/send").header("Authorization", SCHEDULER)).andExpect(status().isOk());
        assertThat(push.sent).hasSize(1);
    }

    @Test
    void 푸시_서비스가_없다고_답한_구독은_지우고_실패한_구독은_둔다() throws Exception {
        learn(userId);
        turnOn(userId, 20, PHONE);
        subscribe(userId, LAPTOP).andExpect(status().isNoContent());
        String tablet = "https://web.push.apple.com/tablet";
        subscribe(userId, tablet).andExpect(status().isNoContent());
        push.expire(PHONE);
        push.fail(tablet);

        at(1, 20);
        JsonNode outcome = send();

        assertThat(outcome.get("notified").asInt()).isEqualTo(1);
        assertThat(outcome.get("expired").asInt()).isEqualTo(1);
        assertThat(outcome.get("failed").asInt()).isEqualTo(1);
        assertThat(push.sent).extracting(FakePushSender.Sent::endpoint).containsExactly(LAPTOP);
        assertThat(jdbc.queryForList("select endpoint from push_subscription order by id", String.class))
                .containsExactly(LAPTOP, tablet);
    }

    @Test
    void 계정을_지우면_구독과_알림_설정도_지운다() throws Exception {
        long other = createUser("남는사람");
        turnOn(userId, 20, PHONE);
        turnOn(other, 21, LAPTOP);

        mvc.perform(delete("/api/me").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isNoContent());

        assertThat(rows("push_subscription", userId)).isZero();
        assertThat(rows("reminder_setting", userId)).isZero();
        assertThat(rows("push_subscription", other)).isEqualTo(1);
        assertThat(rows("reminder_setting", other)).isEqualTo(1);
    }

    @Test
    void 알림_설정은_처음에_꺼져_있고_저녁_8시가_기본이며_받을_수_없는_시각은_거절한다() throws Exception {
        mvc.perform(get("/api/me/reminder").header("X-Dev-User-Id", userId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.hour").value(20))
                .andExpect(jsonPath("$.minute").value(0));

        saveSetting(userId, true, 5).andExpect(status().isBadRequest());
        saveSetting(userId, true, 24).andExpect(status().isBadRequest());
        saveSetting(userId, true, 8).andExpect(status().isOk());
        mvc.perform(get("/api/me/reminder").header("X-Dev-User-Id", userId))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.hour").value(8));

        mvc.perform(get("/api/me/reminder")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/me/reminder").header("X-Dev-User-Id", userId)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\": true, \"hour\": 9}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void 구독은_아는_푸시_서비스의_주소와_맞는_키만_받는다() throws Exception {
        subscribe(userId, "https://example.com/push/1").andExpect(status().isBadRequest());
        subscribe(userId, "http://fcm.googleapis.com/fcm/send/1").andExpect(status().isBadRequest());
        subscribe(userId, "https://fcm.googleapis.com.example.com/1").andExpect(status().isBadRequest());
        subscribe(userId, "https://169.254.169.254/latest").andExpect(status().isBadRequest());
        subscription(userId, PHONE, "not-a-key", "BTBZMqHH6r4Tts7J_aSIgg").andExpect(status().isBadRequest());
        subscription(userId, PHONE, p256dh, "short").andExpect(status().isBadRequest());
        assertThat(rows("push_subscription", userId)).isZero();

        subscribe(userId, PHONE).andExpect(status().isNoContent());
        // 같은 브라우저가 다시 보내면 한 줄 그대로다
        subscribe(userId, PHONE).andExpect(status().isNoContent());
        assertThat(rows("push_subscription", userId)).isEqualTo(1);

        // 같은 브라우저에서 다른 사용자가 알림을 켜면 그 사람의 구독이 된다
        long other = createUser("같은폰쓰는사람");
        subscribe(other, PHONE).andExpect(status().isNoContent());
        assertThat(rows("push_subscription", userId)).isZero();
        assertThat(rows("push_subscription", other)).isEqualTo(1);

        // 남의 구독은 지울 수 없다
        unsubscribe(userId, PHONE).andExpect(status().isNoContent());
        assertThat(rows("push_subscription", other)).isEqualTo(1);
        unsubscribe(other, PHONE).andExpect(status().isNoContent());
        assertThat(rows("push_subscription", other)).isZero();
    }

    @Test
    void 시험_알림은_내_브라우저에만_가고_복습_알림의_하루_한_번과_따로다() throws Exception {
        long other = createUser("다른사람");
        learn(userId);
        turnOn(userId, 20, PHONE);
        turnOn(other, 20, LAPTOP);

        mvc.perform(post("/api/me/reminder/test").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(1));
        assertThat(push.sent).extracting(FakePushSender.Sent::endpoint).containsExactly(PHONE);
        assertThat(push.sent.get(0).payload()).contains("알림이 켜졌어요").doesNotContain("알림받는사람");
        // 누르면 복습 알림과 같은 화면이 열린다
        assertThat(json.readTree(push.sent.get(0).payload()).get("url").asText()).isEqualTo("/check");
        mvc.perform(post("/api/me/reminder/test").with(csrf())).andExpect(status().isUnauthorized());

        // 시험 알림을 받은 날에도 복습 알림은 그대로 간다
        at(1, 20);
        mvc.perform(post("/api/me/reminder/test").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isOk());
        assertThat(send().get("notified").asInt()).isEqualTo(1);
    }

    @Test
    void 화면은_로그인_없이_알림을_보낼_수_있는_서버인지와_공개_키를_받는다() throws Exception {
        mvc.perform(get("/api/push/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.publicKey").value(FakePushSender.PUBLIC_KEY));
    }

    /** 시작한 날에서 days일 뒤 한국 시간 hour시 정각 (시작 시각이 10시다) */
    private void at(int days, int hour) {
        at(days, hour, 0);
    }

    private void at(int days, int hour, int minute) {
        clock.set(START.plus(Duration.ofDays(days)).plus(Duration.ofHours(hour - 10)).plus(Duration.ofMinutes(minute)));
    }

    private JsonNode send() throws Exception {
        String body = mvc.perform(post("/api/reminders/send").header("Authorization", SCHEDULER))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return json.readTree(body);
    }

    private void turnOn(long user, int hour, String endpoint) throws Exception {
        subscribe(user, endpoint).andExpect(status().isNoContent());
        saveSetting(user, true, hour).andExpect(status().isOk());
    }

    private ResultActions saveSetting(long user, boolean enabled, int hour) throws Exception {
        return mvc.perform(put("/api/me/reminder").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("enabled", enabled, "hour", hour))));
    }

    private ResultActions saveSetting(long user, boolean enabled, int hour, int minute) throws Exception {
        return mvc.perform(put("/api/me/reminder").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("enabled", enabled, "hour", hour, "minute", minute))));
    }

    private ResultActions subscribe(long user, String endpoint) throws Exception {
        return subscription(user, endpoint, p256dh, "BTBZMqHH6r4Tts7J_aSIgg");
    }

    private ResultActions subscription(long user, String endpoint, String key, String auth) throws Exception {
        return mvc.perform(post("/api/me/push-subscriptions").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("endpoint", endpoint, "p256dh", key, "auth", auth))));
    }

    private ResultActions unsubscribe(long user, String endpoint) throws Exception {
        return mvc.perform(post("/api/me/push-subscriptions/remove").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("endpoint", endpoint))));
    }

    /** 배운 날 문제 a1을 맞힌다. 핵심 질문 q1의 첫 복습이 다음 날로 잡힌다 */
    private void learn(long user) throws Exception {
        long version = jdbc.queryForObject("select current_version_id from question where external_key = ?",
                Long.class, "dev/review/a1");
        String body = """
                {"clientSubmissionId": "%s", "questionVersionId": %d, "selected": "1", "mode": "LESSON"}
                """.formatted(UUID.randomUUID(), version);
        mvc.perform(post("/api/submissions").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
    }

    /** 오늘 복습에 나온 q1을 직접 설명해 통과한다 */
    private void review(long user) throws Exception {
        long coreQuestion = jdbc.queryForObject("select id from core_question where external_key = ?", Long.class,
                "dev/review/q1");
        String body = json.writeValueAsString(Map.of(
                "clientSubmissionId", UUID.randomUUID(), "coreQuestionId", coreQuestion, "answer", "전부 말했어요"));
        mvc.perform(post("/api/me/reviews/explanations").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        assertThat(rows("review_check", user)).isEqualTo(1);
    }

    private int rows(String table, long user) {
        return jdbc.queryForObject("select count(*) from " + table + " where user_id = ?", Integer.class, user);
    }
}

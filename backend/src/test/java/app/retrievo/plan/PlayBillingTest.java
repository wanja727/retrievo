package app.retrievo.plan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.plan.PlayDeveloperApi.OneTime;
import app.retrievo.plan.PlayDeveloperApi.Subscription;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Google Play 결제 → 이용권. Play API는 가짜(FakePlayDeveloperApi)이고, 실시간 알림은 "Bearer pubsub-ok"만 믿는다.
 * 무료 제한을 켜 두어 이용권이 실제로 요금제를 바꾸는지 본다. 시작은 2026-11-17 10:00 KST
 */
@TestPropertySource(properties = {
        "retrievo.plans.enforce=true",
        "retrievo.play.package-name=app.retrievo.test"})
class PlayBillingTest extends IntegrationTest {

    private static final String PACKAGE = "app.retrievo.test";

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    long userId;

    @BeforeEach
    void setUp() {
        userId = createUser("buyer");
    }

    @Test
    void 결제_설정을_화면에_알려준다() throws Exception {
        mvc.perform(get("/api/play/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.packageName").value(PACKAGE))
                .andExpect(jsonPath("$.products.monthly").value("retrievo_monthly"))
                .andExpect(jsonPath("$.products.pass3m").value("retrievo_pass_3m"));
    }

    @Test
    void 구독을_받으면_이용권을_만들고_승인한다_다시_보내도_같다() throws Exception {
        play.putSubscription("tok-m", active("retrievo_monthly", days(30), null));

        claim(userId, "retrievo_monthly", "tok-m").andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("MONTHLY"))
                .andExpect(jsonPath("$.full").value(true));
        claim(userId, "retrievo_monthly", "tok-m").andExpect(status().isOk());

        assertThat(play.acknowledged).containsExactly("tok-m");
        assertThat(jdbc.queryForObject("select count(*) from plan_grant", Integer.class)).isEqualTo(1);
    }

    @Test
    void 다른_계정이_받은_구매는_받지_않는다() throws Exception {
        play.putSubscription("tok-m", active("retrievo_monthly", days(30), null));
        claim(userId, "retrievo_monthly", "tok-m").andExpect(status().isOk());
        long other = createUser("other");

        claim(other, "retrievo_monthly", "tok-m").andExpect(status().isConflict());
    }

    @Test
    void Play에_없거나_대기_중인_구매는_받지_않는다() throws Exception {
        claim(userId, "retrievo_monthly", "nope").andExpect(status().isNotFound());
        play.putSubscription("tok-p", new Subscription("SUBSCRIPTION_STATE_PENDING", false, "retrievo_monthly",
                null, null, null, null));
        claim(userId, "retrievo_monthly", "tok-p").andExpect(status().isConflict());
        claim(userId, "unknown", "tok-p").andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("select count(*) from plan_grant", Integer.class)).isZero();
    }

    @Test
    void 패스는_90일을_주고_소비하며_남은_기간_뒤에_이어_붙인다() throws Exception {
        play.putOneTime("pass-1", new OneTime(0, false, "GPA.1", START));
        play.putOneTime("pass-2", new OneTime(0, false, "GPA.2", START));

        claim(userId, "retrievo_pass_3m", "pass-1").andExpect(jsonPath("$.plan").value("PASS_3M"));
        claim(userId, "retrievo_pass_3m", "pass-2").andExpect(status().isOk());

        assertThat(play.consumed).containsExactly("pass-1", "pass-2");
        Instant latest = jdbc.queryForObject("select max(expires_at) from plan_grant where user_id = ?",
                java.sql.Timestamp.class, userId).toInstant();
        assertThat(latest).isEqualTo(START.plus(Duration.ofDays(180)));
    }

    @Test
    void 갱신_알림이_오면_Play에서_다시_읽어_기간을_늘린다() throws Exception {
        play.putSubscription("tok-m", active("retrievo_monthly", days(30), null));
        claim(userId, "retrievo_monthly", "tok-m");
        clock.advance(Duration.ofDays(31));
        planOf(userId).andExpect(jsonPath("$.plan").value("FREE"));

        play.putSubscription("tok-m", active("retrievo_monthly", days(61), null));
        notify(subscriptionNote("tok-m")).andExpect(status().isNoContent());

        planOf(userId).andExpect(jsonPath("$.plan").value("MONTHLY"));
    }

    @Test
    void 업그레이드하면_새_구매가_이전_구매의_주인에게_가고_이전_이용권은_끊는다() throws Exception {
        play.putSubscription("tok-m", active("retrievo_monthly", days(30), null));
        claim(userId, "retrievo_monthly", "tok-m");

        play.putSubscription("tok-y", active("retrievo_yearly", days(365), "tok-m"));
        notify(subscriptionNote("tok-y")).andExpect(status().isNoContent());

        planOf(userId).andExpect(jsonPath("$.plan").value("YEARLY"));
        assertThat(jdbc.queryForObject("select revoked_at is not null from plan_grant where external_id = 'tok-m'",
                Boolean.class)).isTrue();
        assertThat(play.acknowledged).contains("tok-y");
    }

    @Test
    void 환불_알림이_오면_이용권을_끊는다() throws Exception {
        play.putSubscription("tok-m", active("retrievo_monthly", days(30), null));
        claim(userId, "retrievo_monthly", "tok-m");

        notify(Map.of("version", "1.0", "packageName", PACKAGE, "eventTimeMillis", "1",
                "voidedPurchaseNotification", Map.of("purchaseToken", "tok-m", "orderId", "GPA.1",
                        "productType", 1, "refundType", 1))).andExpect(status().isNoContent());

        planOf(userId).andExpect(jsonPath("$.plan").value("FREE"));
    }

    @Test
    void 확인할_수_없는_알림은_거부하고_다른_앱의_알림은_버린다() throws Exception {
        play.putSubscription("tok-x", active("retrievo_monthly", days(30), null));
        String body = push(subscriptionNote("tok-x"));

        mvc.perform(post("/api/play/notifications").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        Map<String, Object> otherApp = Map.of("version", "1.0", "packageName", "com.other", "eventTimeMillis", "1",
                "subscriptionNotification", Map.of("version", "1.0", "notificationType", 2, "purchaseToken", "tok-x"));
        notify(otherApp).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from plan_grant", Integer.class)).isZero();
    }

    @Test
    void 계정을_지우면_결제_기록은_사람과_떼어_남기고_직접_준_이용권은_지운다() throws Exception {
        play.putSubscription("tok-m", active("retrievo_monthly", days(30), null));
        claim(userId, "retrievo_monthly", "tok-m");
        jdbc.update("""
                insert into plan_grant (user_id, plan, source, starts_at, expires_at)
                values (?, 'GRANT', 'MANUAL', now(), now() + interval '1 day')
                """, userId);

        mvc.perform(delete("/api/me").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isNoContent());

        assertThat(jdbc.queryForObject("select count(*) from plan_grant", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "select source = 'PLAY' and user_id is null from plan_grant where external_id = 'tok-m'",
                Boolean.class)).isTrue();
        long newcomer = createUser("newcomer");
        claim(newcomer, "retrievo_monthly", "tok-m").andExpect(status().isConflict());
    }

    private static Subscription active(String productId, Instant expiry, String linked) {
        return new Subscription("SUBSCRIPTION_STATE_ACTIVE", false, productId, START, expiry, linked, "GPA.order");
    }

    private static Instant days(int days) {
        return START.plus(Duration.ofDays(days));
    }

    private ResultActions claim(long user, String productId, String token) throws Exception {
        return mvc.perform(post("/api/me/purchases/play").header("X-Dev-User-Id", user).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("productId", productId, "purchaseToken", token))));
    }

    private ResultActions planOf(long user) throws Exception {
        return mvc.perform(get("/api/me/plan").header("X-Dev-User-Id", user)).andExpect(status().isOk());
    }

    private static Map<String, Object> subscriptionNote(String token) {
        return Map.of("version", "1.0", "packageName", PACKAGE, "eventTimeMillis", "1",
                "subscriptionNotification", Map.of("version", "1.0", "notificationType", 2, "purchaseToken", token));
    }

    /** Pub/Sub 푸시 모양으로 감싸 보낸다. 알림 경로는 CSRF 토큰 없이 받는다 */
    private ResultActions notify(Map<String, Object> note) throws Exception {
        return mvc.perform(post("/api/play/notifications").header("Authorization", "Bearer pubsub-ok")
                .contentType(MediaType.APPLICATION_JSON).content(push(note)));
    }

    private String push(Map<String, Object> note) throws Exception {
        String data = Base64.getEncoder().encodeToString(json.writeValueAsBytes(note));
        return json.writeValueAsString(Map.of("message", Map.of("data", data, "messageId", "m1"),
                "subscription", "projects/p/subscriptions/s"));
    }
}

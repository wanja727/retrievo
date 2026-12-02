package app.retrievo.plan;

import app.retrievo.auth.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Google Play 결제: 화면이 쓰는 설정, 구매 받기, 실시간 개발자 알림(RTDN) 받기 */
@RestController
public class PlayController {

    private static final Logger log = LoggerFactory.getLogger(PlayController.class);

    private final PlayPurchases purchases;
    private final Plans plans;
    private final PushAuthenticator pushAuth;
    private final ObjectMapper json;

    PlayController(PlayPurchases purchases, Plans plans, PushAuthenticator pushAuth, ObjectMapper json) {
        this.purchases = purchases;
        this.plans = plans;
        this.pushAuth = pushAuth;
        this.json = json;
    }

    /** enabled: 결제를 받는지. packageName: 구독 관리 링크에 쓴다. products: Play에 가격을 물어볼 상품 id */
    public record PlayConfig(boolean enabled, String packageName, PlayPurchases.Products products) {
    }

    @GetMapping("/api/play/config")
    public PlayConfig config() {
        return new PlayConfig(purchases.enabled(), purchases.packageName(), purchases.products());
    }

    public record PurchaseRequest(@NotBlank String productId, @NotBlank String purchaseToken) {
    }

    /** 결제를 마쳤거나 구매를 복원할 때. 이용권을 만든 뒤의 내 요금제를 돌려준다 */
    @PostMapping("/api/me/purchases/play")
    public PlanController.MyPlan claim(@CurrentUser long userId, @Valid @RequestBody PurchaseRequest request) {
        purchases.claim(userId, request.productId(), request.purchaseToken());
        return PlanController.MyPlan.of(plans.access(userId));
    }

    /**
     * Pub/Sub 푸시로 오는 실시간 개발자 알림. 2xx를 주면 Pub/Sub이 전달을 끝내고, 그 밖이면 다시 보낸다.
     * 알 수 없거나 다른 앱의 알림은 받아들이고 버린다 (다시 받아도 할 일이 없다)
     */
    @PostMapping("/api/play/notifications")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void notification(@RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody JsonNode push) {
        if (!pushAuth.verify(authorization)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "확인할 수 없는 알림이다");
        }
        JsonNode note;
        try {
            byte[] data = Base64.getDecoder().decode(push.path("message").path("data").asText(""));
            note = json.readTree(new String(data, StandardCharsets.UTF_8));
        } catch (IllegalArgumentException | IOException e) {
            log.warn("실시간 알림을 읽지 못해 버린다");
            return;
        }
        if (!purchases.packageName().equals(note.path("packageName").asText())) {
            return;
        }
        if (note.has("subscriptionNotification")) {
            purchases.onSubscriptionChanged(note.path("subscriptionNotification").path("purchaseToken").asText());
        } else if (note.has("voidedPurchaseNotification")) {
            purchases.onVoided(note.path("voidedPurchaseNotification").path("purchaseToken").asText());
        } else if (note.has("oneTimeProductNotification")) {
            // 2: 결제 대기 중이던 일회성 구매가 취소되었다. 받은 이용권이 있으면 끊는다
            JsonNode oneTime = note.path("oneTimeProductNotification");
            if (oneTime.path("notificationType").asInt() == 2) {
                purchases.onVoided(oneTime.path("purchaseToken").asText());
            }
        } else if (note.has("testNotification")) {
            log.info("Play 테스트 알림을 받았다");
        }
    }
}

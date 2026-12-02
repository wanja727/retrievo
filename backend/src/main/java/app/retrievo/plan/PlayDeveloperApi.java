package app.retrievo.plan;

import java.time.Instant;
import java.util.Optional;

/**
 * Google Play Developer API에서 쓰는 부분. 구매가 진짜인지와 지금 상태는 늘 여기서 확인한다
 * (화면이 보낸 값이나 실시간 알림의 내용만 믿지 않는다).
 * 운영은 {@link HttpPlayDeveloperApi}, 테스트는 가짜로 바꿔 끼운다.
 */
public interface PlayDeveloperApi {

    /**
     * 구독 구매 (purchases.subscriptionsv2). state는 SUBSCRIPTION_STATE_* 값, acknowledged는 승인을 마쳤는지.
     * productId와 expiryTime은 첫 줄(lineItems[0])의 값이다. linkedPurchaseToken은 이 구매가 대신한 이전 구매다
     */
    record Subscription(String state, boolean acknowledged, String productId, Instant startTime, Instant expiryTime,
            String linkedPurchaseToken, String orderId) {

        /** 지금 결제가 유효해 유료 기능을 열어야 하는 상태 (해지했어도 기간이 남은 CANCELED 포함) */
        public boolean entitles() {
            return switch (state) {
                case "SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
                        "SUBSCRIPTION_STATE_CANCELED" -> true;
                default -> false;
            };
        }
    }

    /** 일회성 상품 구매 (purchases.products). purchaseState 0 결제 완료, 1 취소, 2 대기 */
    record OneTime(int purchaseState, boolean consumed, String orderId, Instant purchaseTime) {
    }

    /** 없는 구매 토큰이면 비어 있다 */
    Optional<Subscription> subscription(String purchaseToken);

    Optional<OneTime> oneTime(String productId, String purchaseToken);

    /** 구독을 승인한다. 사흘 안에 승인하지 않으면 Google이 환불한다 */
    void acknowledgeSubscription(String productId, String purchaseToken);

    /** 일회성 상품을 소비한다. 그래야 같은 상품(3개월 패스)을 다시 살 수 있다. 소비하면 승인도 된다 */
    void consumeOneTime(String productId, String purchaseToken);

    /** 결제 실패나 API 오류. 화면에는 잠시 뒤 다시 시도하라고 알린다 */
    class PlayApiException extends RuntimeException {
        public PlayApiException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}

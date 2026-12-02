package app.retrievo.support;

import app.retrievo.plan.PlayDeveloperApi;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** 테스트용 Play Developer API. 테스트가 구매를 넣어 두면 그대로 돌려주고, 승인 · 소비 호출을 기록한다 */
public class FakePlayDeveloperApi implements PlayDeveloperApi {

    private final Map<String, Subscription> subscriptions = new HashMap<>();
    private final Map<String, OneTime> oneTimes = new HashMap<>();
    public final List<String> acknowledged = new ArrayList<>();
    public final List<String> consumed = new ArrayList<>();

    public void reset() {
        subscriptions.clear();
        oneTimes.clear();
        acknowledged.clear();
        consumed.clear();
    }

    public void putSubscription(String token, Subscription subscription) {
        subscriptions.put(token, subscription);
    }

    public void putOneTime(String token, OneTime purchase) {
        oneTimes.put(token, purchase);
    }

    @Override
    public Optional<Subscription> subscription(String purchaseToken) {
        return Optional.ofNullable(subscriptions.get(purchaseToken));
    }

    @Override
    public Optional<OneTime> oneTime(String productId, String purchaseToken) {
        return Optional.ofNullable(oneTimes.get(purchaseToken));
    }

    @Override
    public void acknowledgeSubscription(String productId, String purchaseToken) {
        acknowledged.add(purchaseToken);
        Subscription s = subscriptions.get(purchaseToken);
        subscriptions.put(purchaseToken, new Subscription(s.state(), true, s.productId(), s.startTime(),
                s.expiryTime(), s.linkedPurchaseToken(), s.orderId()));
    }

    @Override
    public void consumeOneTime(String productId, String purchaseToken) {
        consumed.add(purchaseToken);
        OneTime p = oneTimes.get(purchaseToken);
        oneTimes.put(purchaseToken, new OneTime(p.purchaseState(), true, p.orderId(), p.purchaseTime()));
    }
}

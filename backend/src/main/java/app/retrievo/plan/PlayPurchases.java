package app.retrievo.plan;

import app.retrievo.plan.PlayDeveloperApi.OneTime;
import app.retrievo.plan.PlayDeveloperApi.Subscription;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * Google Play 결제를 이용권(plan_grant)으로 바꾼다. 한 구매 토큰이 이용권 한 줄이다 (external_id).
 * <ul>
 *   <li>화면이 결제를 마치면 구매 토큰을 보낸다({@link #claim}). Play API로 확인한 뒤 그 사용자에게 이용권을 주고
 *       구독은 승인, 3개월 패스는 소비한다. 같은 토큰을 다시 보내면 같은 결과다(구매 복원도 이 길로 온다)</li>
 *   <li>갱신 · 해지 · 보류 · 환불은 실시간 알림으로 온다({@link #onSubscriptionChanged}, {@link #onVoided}).
 *       알림은 "바뀌었다"는 신호일 뿐이라 상태는 Play API에서 다시 읽는다</li>
 *   <li>다른 사용자가 이미 가진 토큰은 받지 않는다. 토큰은 구매한 기기만 안다</li>
 * </ul>
 */
@Service
public class PlayPurchases {

    private static final Logger log = LoggerFactory.getLogger(PlayPurchases.class);

    private final PlayDeveloperApi api;
    private final JdbcClient jdbc;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final String packageName;
    private final String monthly;
    private final String yearly;
    private final String pass;
    private final int passDays;

    PlayPurchases(PlayDeveloperApi api, JdbcClient jdbc, TransactionTemplate transaction, Clock clock,
            @Value("${retrievo.play.package-name}") String packageName,
            @Value("${retrievo.play.products.monthly}") String monthly,
            @Value("${retrievo.play.products.yearly}") String yearly,
            @Value("${retrievo.play.products.pass-3m}") String pass,
            @Value("${retrievo.play.pass-days}") int passDays) {
        this.api = api;
        this.jdbc = jdbc;
        this.transaction = transaction;
        this.clock = clock;
        this.packageName = packageName;
        this.monthly = monthly;
        this.yearly = yearly;
        this.pass = pass;
        this.passDays = passDays;
    }

    /** 결제를 받을 수 있는지. 앱의 패키지 이름을 설정해야 켜진다 */
    public boolean enabled() {
        return !packageName.isBlank();
    }

    public String packageName() {
        return packageName;
    }

    /** 화면이 Play에 물어볼 상품 id. 가격과 이름은 화면이 Play에서 받아 보여 준다 */
    public record Products(String monthly, String yearly, String pass3m) {
    }

    public Products products() {
        return new Products(monthly, yearly, pass);
    }

    /** 결제를 마친 구매를 이 사용자의 이용권으로 만든다. 이미 받은 구매면 그대로 둔다 */
    public void claim(long userId, String productId, String purchaseToken) {
        if (!enabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "아직 결제를 받지 않는다");
        }
        if (productId.equals(pass)) {
            claimPass(userId, purchaseToken);
        } else if (productId.equals(monthly) || productId.equals(yearly)) {
            claimSubscription(userId, purchaseToken);
        } else {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "모르는 상품이다");
        }
    }

    private void claimSubscription(long userId, String token) {
        Subscription sub = api.subscription(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Play에 없는 구매다"));
        if ("SUBSCRIPTION_STATE_PENDING".equals(sub.state())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "결제가 아직 끝나지 않았다");
        }
        String plan = planOf(sub.productId());
        transaction.executeWithoutResult(status -> {
            Long owner = ownerOf(token).orElse(null);
            if (owner != null && owner != userId) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "다른 계정이 이미 받은 구매다");
            }
            upsertSubscription(userId, plan, token, sub);
            revokeReplaced(userId, sub.linkedPurchaseToken());
        });
        if (!sub.acknowledged() && sub.entitles()) {
            api.acknowledgeSubscription(sub.productId(), token);
        }
    }

    private void claimPass(long userId, String token) {
        OneTime purchase = api.oneTime(pass, token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Play에 없는 구매다"));
        if (purchase.purchaseState() == 2) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "결제가 아직 끝나지 않았다");
        }
        if (purchase.purchaseState() != 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "취소된 구매다");
        }
        transaction.executeWithoutResult(status -> {
            Long owner = ownerOf(token).orElse(null);
            if (owner != null) {
                if (owner != userId) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "다른 계정이 이미 받은 구매다");
                }
                return;
            }
            // 이미 유효한 이용권이 있으면 그 뒤에 이어 붙인다. 패스를 미리 사 두어도 기간이 겹쳐 사라지지 않는다
            jdbc.sql("select pg_advisory_xact_lock(?)").param(userId).query(Object.class).single();
            Instant now = clock.instant();
            Instant start = latestExpiry(userId).filter(e -> e.isAfter(now)).orElse(now);
            jdbc.sql("""
                            insert into plan_grant (user_id, plan, source, external_id, starts_at, expires_at, note,
                                                    created_at, updated_at)
                            values (?, 'PASS_3M', 'PLAY', ?, ?, ?, ?, ?, ?)
                            """)
                    .params(userId, token, ts(start), ts(start.plus(Duration.ofDays(passDays))), purchase.orderId(),
                            ts(now), ts(now))
                    .update();
        });
        if (!purchase.consumed()) {
            api.consumeOneTime(pass, token);
        }
    }

    /**
     * 구독 알림: 상태를 Play에서 다시 읽어 이용권에 반영한다.
     * 아직 아무도 받지 않은 토큰이면, 이 구매가 대신한 이전 구매(업그레이드 · 재구독)의 주인에게 넘긴다.
     * 그것도 없으면 화면이 구매를 보낼 때 만든다
     */
    public void onSubscriptionChanged(String token) {
        Optional<Subscription> found = api.subscription(token);
        if (found.isEmpty()) {
            log.warn("알림의 구독을 Play에서 찾지 못했다");
            return;
        }
        Subscription sub = found.get();
        if ("SUBSCRIPTION_STATE_PENDING".equals(sub.state())) {
            return;
        }
        transaction.executeWithoutResult(status -> {
            Optional<Long> owner = ownerOf(token)
                    .or(() -> Optional.ofNullable(sub.linkedPurchaseToken()).flatMap(this::ownerOf));
            if (owner.isEmpty()) {
                return;
            }
            upsertSubscription(owner.get(), planOf(sub.productId()), token, sub);
            revokeReplaced(owner.get(), sub.linkedPurchaseToken());
        });
        if (!sub.acknowledged() && sub.entitles() && ownerOf(token).isPresent()) {
            api.acknowledgeSubscription(sub.productId(), token);
        }
    }

    /** 환불 · 지불 거절로 취소된 구매. 그 이용권을 바로 끊는다 */
    public void onVoided(String token) {
        int updated = jdbc.sql("""
                        update plan_grant set revoked_at = ?, updated_at = ?
                        where external_id = ? and revoked_at is null
                        """)
                .params(ts(clock.instant()), ts(clock.instant()), token)
                .update();
        if (updated == 0) {
            log.info("취소 알림의 구매에 해당하는 이용권이 없다");
        }
    }

    private void upsertSubscription(long userId, String plan, String token, Subscription sub) {
        Instant now = clock.instant();
        Instant start = sub.startTime() != null ? sub.startTime() : now;
        // 만료 시각이 없거나 시작보다 이르면(이미 끝난 구독) 시작 직후로 둔다. 유효하지 않은 이용권으로 남는다
        Instant expiry = sub.expiryTime() != null && sub.expiryTime().isAfter(start)
                ? sub.expiryTime() : start.plusSeconds(1);
        jdbc.sql("""
                        insert into plan_grant (user_id, plan, source, external_id, starts_at, expires_at, note,
                                                created_at, updated_at)
                        values (?, ?, 'PLAY', ?, ?, ?, ?, ?, ?)
                        on conflict (external_id) do update
                            set plan = excluded.plan, starts_at = excluded.starts_at,
                                expires_at = excluded.expires_at, note = excluded.note, updated_at = excluded.updated_at
                        """)
                .params(userId, plan, token, ts(start), ts(expiry), sub.orderId(), ts(now), ts(now))
                .update();
    }

    /** 업그레이드 · 재구독으로 대신하게 된 이전 구매의 이용권을 끊는다. 같은 사용자의 것만 */
    private void revokeReplaced(long userId, String linkedToken) {
        if (linkedToken == null) {
            return;
        }
        jdbc.sql("""
                        update plan_grant set revoked_at = ?, updated_at = ?
                        where external_id = ? and user_id = ? and revoked_at is null
                        """)
                .params(ts(clock.instant()), ts(clock.instant()), linkedToken, userId)
                .update();
    }

    private String planOf(String productId) {
        if (productId.equals(monthly)) {
            return "MONTHLY";
        }
        if (productId.equals(yearly)) {
            return "YEARLY";
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "모르는 구독 상품이다");
    }

    /** 이 토큰을 받은 사용자. 받은 사람이 계정을 지웠으면(결제 기록만 남음) 0을 돌려 다른 사람이 받지 못하게 한다 */
    private Optional<Long> ownerOf(String token) {
        return jdbc.sql("select coalesce(user_id, 0) from plan_grant where external_id = ?")
                .param(token)
                .query(Long.class)
                .optional();
    }

    private Optional<Instant> latestExpiry(long userId) {
        return jdbc.sql("""
                        select max(expires_at) from plan_grant
                        where user_id = ? and revoked_at is null and expires_at > ?
                        """)
                .params(userId, ts(clock.instant()))
                .query((rs, n) -> Optional.ofNullable(rs.getTimestamp(1)).map(Timestamp::toInstant))
                .single();
    }

    private static Timestamp ts(Instant instant) {
        return Timestamp.from(instant);
    }
}

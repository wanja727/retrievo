package app.retrievo.plan;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * 요금제 권한. 사용자가 지금 유료 기능을 쓸 수 있는지와, 쓸 수 없으면 무료 범위가 어디까지인지 정한다.
 * <ul>
 *   <li>유료: 지금 유효한 이용권(plan_grant)이 있다. 모든 레슨을 복습하고 하루 채점 한도가 크다</li>
 *   <li>무료: 과정마다 앞의 몇 레슨만 복습하고, 하루 채점 한도가 작다. 레슨 당일 문제는 모두 무료다</li>
 *   <li>retrievo.plans.enforce=false(결제를 붙이기 전)이면 모두에게 유료와 같은 범위를 연다</li>
 * </ul>
 * 이용권이 끝나도 복습 기록은 지우지 않는다. 무료 범위 밖 레슨의 복습만 멈췄다가 다시 구독하면 이어진다.
 */
@Service
public class Plans {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final boolean enforce;
    private final int freeLessonsPerUnit;
    private final int freeDailyGrading;
    private final int paidDailyGrading;

    Plans(JdbcClient jdbc, Clock clock,
            @Value("${retrievo.plans.enforce}") boolean enforce,
            @Value("${retrievo.plans.free-lessons-per-unit}") int freeLessonsPerUnit,
            @Value("${retrievo.plans.free-daily-grading}") int freeDailyGrading,
            @Value("${retrievo.grading.daily-limit}") int paidDailyGrading) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.enforce = enforce;
        this.freeLessonsPerUnit = freeLessonsPerUnit;
        this.freeDailyGrading = freeDailyGrading;
        this.paidDailyGrading = paidDailyGrading;
    }

    /** 지금 유효한 이용권 가운데 가장 늦게 끝나는 것 */
    public record Grant(String plan, Instant expiresAt) {
    }

    /**
     * 사용자의 지금 권한.
     * grant: 유효한 이용권, 없으면 null. enforced: 무료 제한을 실제로 적용하는지.
     * full: 모든 레슨을 복습할 수 있는지 (이용권이 있거나 제한을 적용하지 않을 때).
     * freeLessonsPerUnit: full이 아닐 때 복습할 수 있는 과정마다의 레슨 수. dailyGrading: 하루 채점 한도
     */
    public record Access(Grant grant, boolean enforced, boolean full, int freeLessonsPerUnit, int dailyGrading) {
    }

    public Access access(long userId) {
        Grant grant = activeGrant(userId).orElse(null);
        boolean full = !enforce || grant != null;
        return new Access(grant, enforce, full, freeLessonsPerUnit, full ? paidDailyGrading : freeDailyGrading);
    }

    Optional<Grant> activeGrant(long userId) {
        Instant now = clock.instant();
        return jdbc.sql("""
                        select plan, expires_at from plan_grant
                        where user_id = ? and revoked_at is null and starts_at <= ? and expires_at > ?
                        order by expires_at desc
                        limit 1
                        """)
                .params(userId, Timestamp.from(now), Timestamp.from(now))
                .query((rs, n) -> new Grant(rs.getString("plan"), rs.getTimestamp("expires_at").toInstant()))
                .optional();
    }

    /**
     * 운영자가 직접 이용권을 준다 (테스터, 장애 보상). 스토어 결제는 결제 연동에서 따로 넣는다.
     * 지금부터 days일 동안 유효하다
     */
    public void grantManually(long userId, int days, String note) {
        Instant now = clock.instant();
        jdbc.sql("""
                        insert into plan_grant (user_id, plan, source, starts_at, expires_at, note, created_at, updated_at)
                        values (?, 'GRANT', 'MANUAL', ?, ?, ?, ?, ?)
                        """)
                .params(userId, Timestamp.from(now),
                        Timestamp.from(now.plus(Duration.ofDays(days))), note,
                        Timestamp.from(now), Timestamp.from(now))
                .update();
    }
}

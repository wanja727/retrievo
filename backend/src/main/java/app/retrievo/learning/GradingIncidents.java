package app.retrievo.learning;

import java.time.Clock;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;

/**
 * 채점하지 못한 답의 수. 모델을 부를 수 없었던 것(503)과 하루 한도를 넘은 것(429)을 센다.
 * 이 답들은 기록(explanation_answer)에 남지 않아서 서버가 켜진 뒤부터 메모리에서만 센다.
 * 다시 배포하거나 서버가 0대로 내려가면 0부터 다시 센다 (운영 지표 화면은 since를 함께 보여 준다)
 */
@Component
public class GradingIncidents {

    private final Instant since;
    private final AtomicLong failed = new AtomicLong();
    private final AtomicLong limited = new AtomicLong();

    GradingIncidents(Clock clock) {
        this.since = clock.instant();
    }

    /** since: 세기 시작한 시각(서버가 켜진 때). failed: 모델을 부를 수 없었던 답. limited: 하루 한도를 넘어 막은 답 */
    public record Snapshot(Instant since, long failed, long limited) {
    }

    public Snapshot snapshot() {
        return new Snapshot(since, failed.get(), limited.get());
    }

    void failed() {
        failed.incrementAndGet();
    }

    void limited() {
        limited.incrementAndGet();
    }
}

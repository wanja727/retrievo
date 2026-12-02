package app.retrievo.support;

import app.retrievo.reminder.PushSender;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 테스트용 푸시 발송기. 푸시 서비스를 부르지 않고 보낸 알림을 적어 둔다.
 * expire(endpoint)를 부르면 그 구독은 없는 구독(410)이라고 답하고, fail(endpoint)는 그 밖의 실패다
 */
public class FakePushSender implements PushSender {

    public static final String PUBLIC_KEY = "test-vapid-public-key";

    public record Sent(String endpoint, String payload) {
    }

    public final List<Sent> sent = new ArrayList<>();
    private final Set<String> expired = new HashSet<>();
    private final Set<String> failing = new HashSet<>();

    public void reset() {
        sent.clear();
        expired.clear();
        failing.clear();
    }

    public void expire(String endpoint) {
        expired.add(endpoint);
    }

    public void fail(String endpoint) {
        failing.add(endpoint);
    }

    @Override
    public boolean enabled() {
        return true;
    }

    @Override
    public String publicKey() {
        return PUBLIC_KEY;
    }

    @Override
    public Result send(Target target, String payload) {
        if (expired.contains(target.endpoint())) {
            return Result.GONE;
        }
        if (failing.contains(target.endpoint())) {
            return Result.FAILED;
        }
        sent.add(new Sent(target.endpoint(), payload));
        return Result.SENT;
    }
}

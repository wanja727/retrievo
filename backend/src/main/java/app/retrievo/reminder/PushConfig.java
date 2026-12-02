package app.retrievo.reminder;

import java.security.GeneralSecurityException;
import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 푸시 알림을 보내는 쪽을 만든다. VAPID 키(VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)가 없어도 서버는 뜬다.
 * 그때는 알림만 꺼지고, 화면은 알림 켜기를 보여 주지 않는다 (채점 키와 같은 방식)
 */
@Configuration(proxyBeanMethods = false)
class PushConfig {

    private static final Logger log = LoggerFactory.getLogger(PushConfig.class);

    @Bean
    PushSender pushSender(
            @Value("${retrievo.push.vapid-public-key}") String publicKey,
            @Value("${retrievo.push.vapid-private-key}") String privateKey,
            @Value("${retrievo.push.subject}") String subject,
            Clock clock) {
        if (publicKey.isBlank() || privateKey.isBlank()) {
            log.warn("VAPID 키가 없다. 복습 알림을 보내지 않는다");
            return new Disabled();
        }
        try {
            return new VapidPushSender(publicKey, privateKey, subject, clock);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            // 키를 잘못 붙여 넣었을 때. 서버를 멈추지 않고 알림만 끈다. 비밀 키는 기록하지 않는다
            log.error("VAPID 키를 읽지 못했다. 복습 알림을 보내지 않는다: {}", e.getMessage());
            return new Disabled();
        }
    }

    static final class Disabled implements PushSender {

        @Override
        public boolean enabled() {
            return false;
        }

        @Override
        public String publicKey() {
            return "";
        }

        @Override
        public Result send(Target target, String payload) {
            return Result.FAILED;
        }
    }
}

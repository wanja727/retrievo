package app.retrievo.reminder;

import com.google.api.client.json.webtoken.JsonWebSignature;
import com.google.auth.oauth2.TokenVerifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Cloud Scheduler 작업에 OIDC 인증을 켜면 요청마다 Google이 서명한 토큰을 붙인다.
 * 서명, 대상(audience), 작업에 정해 둔 서비스 계정의 이메일을 확인한다. 설정이 비어 있으면 모든 호출을 거부한다
 */
@Component
class GoogleReminderCaller implements ReminderCaller {

    private static final Logger log = LoggerFactory.getLogger(GoogleReminderCaller.class);

    private final String serviceAccount;
    private final TokenVerifier verifier;

    GoogleReminderCaller(@Value("${retrievo.reminders.audience}") String audience,
            @Value("${retrievo.reminders.service-account}") String serviceAccount) {
        this.serviceAccount = serviceAccount;
        this.verifier = audience.isBlank() ? null : TokenVerifier.newBuilder().setAudience(audience).build();
    }

    @Override
    public boolean verify(String authorizationHeader) {
        if (verifier == null || serviceAccount.isBlank() || authorizationHeader == null
                || !authorizationHeader.startsWith("Bearer ")) {
            return false;
        }
        try {
            JsonWebSignature token = verifier.verify(authorizationHeader.substring("Bearer ".length()));
            Object email = token.getPayload().get("email");
            Object verified = token.getPayload().get("email_verified");
            return serviceAccount.equals(email) && Boolean.TRUE.equals(verified);
        } catch (TokenVerifier.VerificationException e) {
            log.warn("알림 발송 호출의 토큰을 확인하지 못했다: {}", e.getMessage());
            return false;
        }
    }
}

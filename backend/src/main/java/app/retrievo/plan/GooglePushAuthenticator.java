package app.retrievo.plan;

import com.google.api.client.json.webtoken.JsonWebSignature;
import com.google.auth.oauth2.TokenVerifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Pub/Sub 푸시 구독은 요청마다 Google이 서명한 OIDC 토큰을 붙인다 (푸시 구독에 인증을 켜고 서비스 계정을 정해 둔다).
 * 서명, 대상(audience), 그 서비스 계정의 이메일을 확인한다. 설정이 비어 있으면 모든 알림을 거부한다
 */
@Component
class GooglePushAuthenticator implements PushAuthenticator {

    private static final Logger log = LoggerFactory.getLogger(GooglePushAuthenticator.class);

    private final String audience;
    private final String serviceAccount;
    private final TokenVerifier verifier;

    GooglePushAuthenticator(@Value("${retrievo.play.notifications.audience}") String audience,
            @Value("${retrievo.play.notifications.service-account}") String serviceAccount) {
        this.audience = audience;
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
            log.warn("실시간 알림의 토큰을 확인하지 못했다: {}", e.getMessage());
            return false;
        }
    }
}

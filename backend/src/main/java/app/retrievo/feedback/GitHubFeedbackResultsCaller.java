package app.retrievo.feedback;

import com.google.api.client.json.webtoken.JsonWebSignature;
import com.google.auth.oauth2.TokenVerifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * GitHub은 실행 중인 작업에 몇 분만 쓰는 서명된 토큰(OIDC)을 준다. 그래서 따로 보관할 키가 없다.
 * 서명, 발급자, 대상(audience), 유효 시간과 함께 어느 작업인지(workflow_ref)를 확인한다.
 * workflow_ref에는 저장소, 작업 파일, 브랜치가 모두 들어 있다. 그래서 다른 저장소, 다른 작업, main이 아닌 브랜치의 토큰은 받지 않는다.
 * 설정이 비어 있으면 모든 호출을 거부한다
 */
@Component
class GitHubFeedbackResultsCaller implements FeedbackResultsCaller {

    private static final Logger log = LoggerFactory.getLogger(GitHubFeedbackResultsCaller.class);

    private final String workflow;
    private final TokenVerifier verifier;

    GitHubFeedbackResultsCaller(@Value("${retrievo.feedback-results.audience}") String audience,
            @Value("${retrievo.feedback-results.workflow}") String workflow,
            @Value("${retrievo.feedback-results.issuer}") String issuer,
            @Value("${retrievo.feedback-results.keys-url}") String keysUrl) {
        this.workflow = workflow;
        this.verifier = audience.isBlank() || issuer.isBlank() || keysUrl.isBlank() ? null
                : TokenVerifier.newBuilder()
                        .setAudience(audience)
                        .setIssuer(issuer)
                        .setCertificatesLocation(keysUrl)
                        .build();
    }

    @Override
    public boolean verify(String authorizationHeader) {
        if (verifier == null || workflow.isBlank() || authorizationHeader == null
                || !authorizationHeader.startsWith("Bearer ")) {
            return false;
        }
        try {
            JsonWebSignature token = verifier.verify(authorizationHeader.substring("Bearer ".length()));
            Object from = token.getPayload().get("workflow_ref");
            if (!workflow.equals(from)) {
                log.warn("다른 작업이 의견의 처리 결과를 보냈다: {}", from);
                return false;
            }
            return true;
        } catch (TokenVerifier.VerificationException | IllegalArgumentException e) {
            // 토큰 모양이 아닌 값은 IllegalArgumentException으로 나온다
            log.warn("의견의 처리 결과를 보낸 쪽의 토큰을 확인하지 못했다: {}", e.getMessage());
            return false;
        }
    }
}

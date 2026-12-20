package app.retrievo.feedback;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** 진짜 서명 확인을 돌려 본다. GitHub 대신 이 테스트가 공개 키를 내주고 토큰에 서명한다 */
class GitHubFeedbackResultsCallerTest {

    private static final String AUDIENCE = "https://retrievo.test/api/feedback/results";
    private static final String ISSUER = "https://issuer.test";
    private static final String WORKFLOW = "me/app/.github/workflows/feedback-results.yml@refs/heads/main";

    private static final ObjectMapper json = new ObjectMapper();
    private static HttpServer server;
    private static KeyPair keys;
    private static String keysUrl;

    @BeforeAll
    static void serveKeys() throws Exception {
        keys = newKeys();
        RSAPublicKey key = (RSAPublicKey) keys.getPublic();
        byte[] body = json.writeValueAsBytes(Map.of("keys", List.of(Map.of("kty", "RSA", "alg", "RS256", "use", "sig",
                "kid", "k1", "n", base64(key.getModulus().toByteArray()),
                "e", base64(key.getPublicExponent().toByteArray())))));
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/jwks", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        keysUrl = "http://localhost:" + server.getAddress().getPort() + "/jwks";
    }

    @AfterAll
    static void stop() {
        server.stop(0);
    }

    private final FeedbackResultsCaller caller = new GitHubFeedbackResultsCaller(AUDIENCE, WORKFLOW, ISSUER, keysUrl);

    @Test
    void 정해_둔_작업의_토큰만_받는다() throws Exception {
        assertThat(caller.verify(token(keys, Map.of()))).isTrue();

        assertThat(caller.verify(token(keys, Map.of("workflow_ref",
                "me/app/.github/workflows/feedback-results.yml@refs/heads/other")))).isFalse();
        assertThat(caller.verify(token(keys, Map.of("workflow_ref",
                "someone/app/.github/workflows/feedback-results.yml@refs/heads/main")))).isFalse();
        assertThat(caller.verify(token(keys, Map.of("workflow_ref",
                "me/app/.github/workflows/backend.yml@refs/heads/main")))).isFalse();
    }

    @Test
    void 대상과_발급자와_유효_시간과_서명이_맞아야_한다() throws Exception {
        assertThat(caller.verify(token(keys, Map.of("aud", "https://elsewhere.test")))).isFalse();
        assertThat(caller.verify(token(keys, Map.of("iss", "https://other.test")))).isFalse();
        assertThat(caller.verify(token(keys, Map.of("exp", Instant.now().minusSeconds(3600).getEpochSecond())))).isFalse();
        assertThat(caller.verify(token(newKeys(), Map.of()))).isFalse();
        assertThat(caller.verify(null)).isFalse();
        assertThat(caller.verify("Bearer ")).isFalse();
        assertThat(caller.verify("Bearer not-a-token")).isFalse();
    }

    @Test
    void 설정이_비어_있으면_모두_거부한다() throws Exception {
        assertThat(new GitHubFeedbackResultsCaller(AUDIENCE, "", ISSUER, keysUrl).verify(token(keys, Map.of()))).isFalse();
        assertThat(new GitHubFeedbackResultsCaller("", WORKFLOW, ISSUER, keysUrl).verify(token(keys, Map.of()))).isFalse();
    }

    private static String token(KeyPair signer, Map<String, Object> changes) throws Exception {
        Map<String, Object> claims = new HashMap<>(Map.of("iss", ISSUER, "aud", AUDIENCE, "workflow_ref", WORKFLOW,
                "iat", Instant.now().getEpochSecond(), "exp", Instant.now().plusSeconds(300).getEpochSecond()));
        claims.putAll(changes);
        String content = base64(json.writeValueAsBytes(Map.of("alg", "RS256", "typ", "JWT", "kid", "k1")))
                + "." + base64(json.writeValueAsBytes(claims));
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(signer.getPrivate());
        signature.update(content.getBytes(StandardCharsets.US_ASCII));
        return "Bearer " + content + "." + base64(signature.sign());
    }

    private static KeyPair newKeys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        return generator.generateKeyPair();
    }

    private static String base64(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}

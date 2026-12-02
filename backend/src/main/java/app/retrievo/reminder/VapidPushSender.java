package app.retrievo.reminder;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.interfaces.ECPrivateKey;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 웹 푸시 프로토콜(RFC 8030)로 푸시 서비스에 알림을 보낸다. 내용은 받는 브라우저만 풀 수 있게 암호화하고,
 * VAPID 서명으로 보내는 서버를 증명한다 ({@link WebPushCrypto})
 */
class VapidPushSender implements PushSender {

    private static final Logger log = LoggerFactory.getLogger(VapidPushSender.class);

    /** 받는 기기가 꺼져 있으면 푸시 서비스가 이만큼 들고 있는다. 그 뒤에 오는 "오늘의 복습" 알림은 쓸모가 없다 */
    private static final Duration TTL = Duration.ofHours(6);
    private static final Duration TOKEN_LIFETIME = Duration.ofHours(12);
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    private final String publicKey;
    private final ECPrivateKey privateKey;
    private final String subject;
    private final Clock clock;
    // 리다이렉트를 따라가지 않는다 (기본값). 푸시 서비스는 리다이렉트하지 않는다
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();

    VapidPushSender(String publicKey, String privateKey, String subject, Clock clock) throws GeneralSecurityException {
        // 한 번 풀었다 다시 적어, 브라우저가 받는 키가 늘 같은 모양(패딩 없는 base64url)이게 한다
        this.publicKey = WebPushCrypto.encode(
                WebPushCrypto.point(WebPushCrypto.publicKey(WebPushCrypto.decode(publicKey))));
        this.privateKey = WebPushCrypto.privateKey(WebPushCrypto.decode(privateKey));
        this.subject = subject;
        this.clock = clock;
    }

    @Override
    public boolean enabled() {
        return true;
    }

    @Override
    public String publicKey() {
        return publicKey;
    }

    @Override
    public Result send(Target target, String payload) {
        try {
            URI endpoint = URI.create(target.endpoint());
            String audience = endpoint.getScheme() + "://" + endpoint.getAuthority();
            String token = WebPushCrypto.vapidToken(audience, subject,
                    clock.instant().plus(TOKEN_LIFETIME).getEpochSecond(), privateKey);
            byte[] body = WebPushCrypto.encrypt(payload.getBytes(StandardCharsets.UTF_8),
                    WebPushCrypto.decode(target.p256dh()), WebPushCrypto.decode(target.auth()));
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(TIMEOUT)
                    .header("Authorization", "vapid t=" + token + ", k=" + publicKey)
                    .header("Content-Encoding", "aes128gcm")
                    .header("Content-Type", "application/octet-stream")
                    .header("TTL", Long.toString(TTL.toSeconds()))
                    .header("Urgency", "normal")
                    // 같은 Topic의 알림이 아직 전달되지 않았으면 새 것으로 바꾼다. 며칠 꺼져 있던 기기에 알림이 쌓이지 않는다
                    .header("Topic", "review")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                return Result.SENT;
            }
            if (status == 404 || status == 410) {
                return Result.GONE;
            }
            // 주소의 뒷부분은 구독을 가리키는 값이라 기록에 남기지 않는다
            log.warn("푸시 알림을 보내지 못했다: {} 응답 {} {}", audience, status, abbreviate(response.body()));
            return Result.FAILED;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Result.FAILED;
        } catch (IOException | GeneralSecurityException | IllegalArgumentException e) {
            log.warn("푸시 알림을 보내지 못했다: {}", e.toString());
            return Result.FAILED;
        }
    }

    private static String abbreviate(String body) {
        return body == null ? "" : body.length() <= 200 ? body : body.substring(0, 200);
    }
}

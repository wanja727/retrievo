package app.retrievo.plan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Google Play Developer API를 REST로 부른다. 인증은 Application Default Credentials라서
 * Cloud Run에서는 서비스의 서비스 계정으로 부르고 키 파일이 없다. 그 계정을 Play Console의 API 접근에 더해 둔다
 * (docs/play-billing.md). 처음 부를 때 인증을 만든다. 결제를 쓰지 않는 로컬에서는 인증이 없어도 서버가 뜬다.
 */
@Component
class HttpPlayDeveloperApi implements PlayDeveloperApi {

    private static final String BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/";
    private static final String SCOPE = "https://www.googleapis.com/auth/androidpublisher";

    private final String packageName;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private volatile GoogleCredentials credentials;

    HttpPlayDeveloperApi(@Value("${retrievo.play.package-name}") String packageName, ObjectMapper json) {
        this.packageName = packageName;
        this.json = json;
    }

    @Override
    public Optional<Subscription> subscription(String purchaseToken) {
        return get("/purchases/subscriptionsv2/tokens/" + encode(purchaseToken)).map(body -> {
            JsonNode line = body.path("lineItems").path(0);
            return new Subscription(
                    body.path("subscriptionState").asText(""),
                    "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED".equals(body.path("acknowledgementState").asText()),
                    line.path("productId").asText(""),
                    instant(body.path("startTime").asText(null)),
                    instant(line.path("expiryTime").asText(null)),
                    textOrNull(body.path("linkedPurchaseToken")),
                    textOrNull(line.path("latestSuccessfulOrderId")));
        });
    }

    @Override
    public Optional<OneTime> oneTime(String productId, String purchaseToken) {
        return get("/purchases/products/" + encode(productId) + "/tokens/" + encode(purchaseToken)).map(body ->
                new OneTime(
                        body.path("purchaseState").asInt(-1),
                        body.path("consumptionState").asInt(0) == 1,
                        textOrNull(body.path("orderId")),
                        Instant.ofEpochMilli(body.path("purchaseTimeMillis").asLong(0))));
    }

    @Override
    public void acknowledgeSubscription(String productId, String purchaseToken) {
        post("/purchases/subscriptions/" + encode(productId) + "/tokens/" + encode(purchaseToken) + ":acknowledge");
    }

    @Override
    public void consumeOneTime(String productId, String purchaseToken) {
        post("/purchases/products/" + encode(productId) + "/tokens/" + encode(purchaseToken) + ":consume");
    }

    private Optional<JsonNode> get(String path) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path)).GET());
        // 없는 토큰이나 다른 앱의 토큰은 404 또는 410이다
        if (response.statusCode() == 404 || response.statusCode() == 410) {
            return Optional.empty();
        }
        check(response);
        try {
            return Optional.of(json.readTree(response.body()));
        } catch (IOException e) {
            throw new PlayApiException("Play API 응답을 읽을 수 없다", e);
        }
    }

    private void post(String path) {
        check(send(HttpRequest.newBuilder(uri(path)).POST(HttpRequest.BodyPublishers.ofString("{}"))
                .header("Content-Type", "application/json")));
    }

    private HttpResponse<String> send(HttpRequest.Builder request) {
        try {
            return http.send(request.timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + accessToken()).build(),
                    HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new PlayApiException("Play API를 부를 수 없다", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PlayApiException("Play API 호출이 끊겼다", e);
        }
    }

    private static void check(HttpResponse<String> response) {
        if (response.statusCode() / 100 != 2) {
            throw new PlayApiException("Play API가 " + response.statusCode() + "을 돌려줬다: "
                    + response.body().substring(0, Math.min(300, response.body().length())), null);
        }
    }

    private String accessToken() throws IOException {
        if (credentials == null) {
            synchronized (this) {
                if (credentials == null) {
                    credentials = GoogleCredentials.getApplicationDefault().createScoped(SCOPE);
                }
            }
        }
        credentials.refreshIfExpired();
        return credentials.getAccessToken().getTokenValue();
    }

    private URI uri(String path) {
        return URI.create(BASE + encode(packageName) + path);
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static Instant instant(String text) {
        return text == null || text.isBlank() ? null : Instant.parse(text);
    }

    private static String textOrNull(JsonNode node) {
        return node.isMissingNode() || node.isNull() || node.asText().isBlank() ? null : node.asText();
    }
}

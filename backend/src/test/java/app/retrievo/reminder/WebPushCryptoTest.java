package app.retrievo.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** 웹 푸시의 암호 계산을 표준 문서의 예제 값으로 확인한다. 스프링과 DB 없이 돈다 */
class WebPushCryptoTest {

    @Test
    void 알림_내용_암호화가_RFC_8291의_예제와_같은_값을_낸다() throws Exception {
        // RFC 8291 5절과 부록 A의 값
        String plaintext = "When I grow up, I want to be a watermelon";
        byte[] receiver = WebPushCrypto.decode(
                "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
        byte[] auth = WebPushCrypto.decode("BTBZMqHH6r4Tts7J_aSIgg");
        KeyPair sender = new KeyPair(
                WebPushCrypto.publicKey(WebPushCrypto.decode(
                        "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8")),
                WebPushCrypto.privateKey(WebPushCrypto.decode("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")));
        byte[] salt = WebPushCrypto.decode("DGv6ra1nlYgDCS1FRnbzlw");

        byte[] body = WebPushCrypto.encrypt(plaintext.getBytes(StandardCharsets.UTF_8), receiver, auth, sender, salt);

        assertThat(WebPushCrypto.encode(body)).isEqualTo(
                "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK"
                        + "6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
    }

    @Test
    void VAPID_토큰은_공개_키로_확인되는_ES256_JWT다() throws Exception {
        KeyPair keys = newKeyPair();

        String token = WebPushCrypto.vapidToken("https://fcm.googleapis.com", "https://retrievo.kr", 1_800_000_000L,
                (ECPrivateKey) keys.getPrivate());

        String[] parts = token.split("\\.");
        assertThat(parts).hasSize(3);
        assertThat(new String(WebPushCrypto.decode(parts[0]), StandardCharsets.UTF_8))
                .isEqualTo("{\"typ\":\"JWT\",\"alg\":\"ES256\"}");
        assertThat(new String(WebPushCrypto.decode(parts[1]), StandardCharsets.UTF_8)).isEqualTo(
                "{\"aud\":\"https://fcm.googleapis.com\",\"exp\":1800000000,\"sub\":\"https://retrievo.kr\"}");
        Signature verifier = Signature.getInstance("SHA256withECDSAinP1363Format");
        verifier.initVerify(keys.getPublic());
        verifier.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(verifier.verify(WebPushCrypto.decode(parts[2]))).isTrue();
    }

    @Test
    void VAPID_키가_없거나_읽을_수_없으면_서버는_뜨고_알림만_꺼진다() throws Exception {
        Clock clock = Clock.fixed(Instant.parse("2026-12-03T00:00:00Z"), ZoneOffset.UTC);
        PushConfig config = new PushConfig();

        assertThat(config.pushSender("", "", "https://retrievo.kr", clock).enabled()).isFalse();
        assertThat(config.pushSender("잘못 붙여 넣은 값", "abc", "https://retrievo.kr", clock).enabled()).isFalse();

        KeyPair keys = newKeyPair();
        String publicKey = WebPushCrypto.encode(WebPushCrypto.point((ECPublicKey) keys.getPublic()));
        byte[] s = ((ECPrivateKey) keys.getPrivate()).getS().toByteArray();
        byte[] scalar = new byte[32];
        int length = Math.min(32, s.length);
        System.arraycopy(s, s.length - length, scalar, 32 - length, length);
        // 비밀값을 붙여 넣을 때 따라온 줄바꿈은 떼고 읽는다
        PushSender sender = config.pushSender(publicKey + "\n", WebPushCrypto.encode(scalar) + "\n",
                "https://retrievo.kr", clock);
        assertThat(sender.enabled()).isTrue();
        assertThat(sender.publicKey()).isEqualTo(publicKey);
    }

    private static KeyPair newKeyPair() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        return generator.generateKeyPair();
    }
}

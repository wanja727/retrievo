package app.retrievo.reminder;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 웹 푸시에 필요한 암호 계산. 라이브러리 없이 JDK만 쓴다.
 *
 * <ul>
 *   <li>알림 내용 암호화 (RFC 8291, aes128gcm): 푸시 서비스(Google, Apple, Mozilla)는 내용을 볼 수 없고 받는 브라우저만 푼다</li>
 *   <li>VAPID 서명 (RFC 8292): 푸시 서비스에 "이 서버가 보낸다"를 증명하는 ES256 JWT</li>
 * </ul>
 *
 * 키는 web-push generate-vapid-keys가 만드는 형식이다: 공개 키는 압축하지 않은 P-256 점 65바이트, 비밀 키는 32바이트, 둘 다 base64url
 */
final class WebPushCrypto {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final ECParameterSpec P256;
    /** 한 레코드의 크기. 알림 내용은 짧아서 늘 한 레코드에 들어간다 */
    private static final int RECORD_SIZE = 4096;

    static {
        try {
            AlgorithmParameters params = AlgorithmParameters.getInstance("EC");
            params.init(new ECGenParameterSpec("secp256r1"));
            P256 = params.getParameterSpec(ECParameterSpec.class);
        } catch (GeneralSecurityException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    private WebPushCrypto() {
    }

    static byte[] decode(String base64url) {
        return Base64.getUrlDecoder().decode(base64url.strip().replace("=", ""));
    }

    static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** 압축하지 않은 점(0x04, x, y) 65바이트를 공개 키로. 곡선 위의 점이 아니면 예외 */
    static ECPublicKey publicKey(byte[] point) throws GeneralSecurityException {
        if (point.length != 65 || point[0] != 4) {
            throw new GeneralSecurityException("P-256 공개 키는 0x04로 시작하는 65바이트다");
        }
        ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(point, 1, 33)),
                new BigInteger(1, Arrays.copyOfRange(point, 33, 65)));
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, P256));
    }

    static ECPrivateKey privateKey(byte[] scalar) throws GeneralSecurityException {
        if (scalar.length != 32) {
            throw new GeneralSecurityException("P-256 비밀 키는 32바이트다");
        }
        return (ECPrivateKey) KeyFactory.getInstance("EC")
                .generatePrivate(new ECPrivateKeySpec(new BigInteger(1, scalar), P256));
    }

    static byte[] point(ECPublicKey key) {
        byte[] out = new byte[65];
        out[0] = 4;
        copyPadded(key.getW().getAffineX(), out, 1);
        copyPadded(key.getW().getAffineY(), out, 33);
        return out;
    }

    private static void copyPadded(BigInteger value, byte[] out, int offset) {
        byte[] bytes = value.toByteArray();
        int from = Math.max(0, bytes.length - 32);
        int length = bytes.length - from;
        System.arraycopy(bytes, from, out, offset + 32 - length, length);
    }

    /** 알림 내용을 받는 브라우저의 공개 키(p256dh)와 비밀값(auth)으로 암호화한다. 돌려주는 값이 요청 본문이다 */
    static byte[] encrypt(byte[] plaintext, byte[] receiverPoint, byte[] authSecret) throws GeneralSecurityException {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(P256, RANDOM);
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(plaintext, receiverPoint, authSecret, generator.generateKeyPair(), salt);
    }

    /** 보내는 쪽 임시 키와 salt를 밖에서 받는다. RFC 8291의 예제 값으로 확인하려고 나눴다 */
    static byte[] encrypt(byte[] plaintext, byte[] receiverPoint, byte[] authSecret, KeyPair sender, byte[] salt)
            throws GeneralSecurityException {
        if (authSecret.length != 16) {
            throw new GeneralSecurityException("auth는 16바이트다");
        }
        if (plaintext.length > RECORD_SIZE - 17 - 86) {
            throw new GeneralSecurityException("알림 내용이 한 레코드보다 길다");
        }
        byte[] senderPoint = point((ECPublicKey) sender.getPublic());
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(sender.getPrivate());
        agreement.doPhase(publicKey(receiverPoint), true);
        byte[] shared = agreement.generateSecret();

        // RFC 8291 3.4: 공유 비밀과 auth로 입력 키를 만든 뒤, RFC 8188의 방식으로 내용 키와 nonce를 만든다
        byte[] keyInfo = concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), receiverPoint, senderPoint);
        byte[] ikm = hkdf(authSecret, shared, keyInfo, 32);
        byte[] key = hkdf(salt, ikm, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16);
        byte[] nonce = hkdf(salt, ikm, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        // 0x02: 마지막 레코드라는 표시
        byte[] ciphertext = cipher.doFinal(concat(plaintext, new byte[] {2}));

        return ByteBuffer.allocate(16 + 4 + 1 + senderPoint.length + ciphertext.length)
                .put(salt).putInt(RECORD_SIZE).put((byte) senderPoint.length).put(senderPoint).put(ciphertext)
                .array();
    }

    /** HKDF(SHA-256)에서 길이 32바이트 이하를 한 번에 뽑는다 */
    private static byte[] hkdf(byte[] salt, byte[] ikm, byte[] info, int length) throws GeneralSecurityException {
        byte[] prk = hmac(salt, ikm);
        return Arrays.copyOf(hmac(prk, concat(info, new byte[] {1})), length);
    }

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    private static byte[] concat(byte[]... parts) {
        int length = 0;
        for (byte[] part : parts) {
            length += part.length;
        }
        ByteBuffer buffer = ByteBuffer.allocate(length);
        for (byte[] part : parts) {
            buffer.put(part);
        }
        return buffer.array();
    }

    /**
     * VAPID JWT. audience는 푸시 서비스의 origin(https://fcm.googleapis.com 같은 것), subject는 운영자에게 닿을 주소,
     * expiresAt은 만료 시각(초). 푸시 서비스는 24시간보다 긴 토큰을 받지 않는다
     */
    static String vapidToken(String audience, String subject, long expiresAt, ECPrivateKey key)
            throws GeneralSecurityException {
        String header = encode("{\"typ\":\"JWT\",\"alg\":\"ES256\"}".getBytes(StandardCharsets.UTF_8));
        String claims = encode(("{\"aud\":\"" + audience + "\",\"exp\":" + expiresAt + ",\"sub\":\"" + subject + "\"}")
                .getBytes(StandardCharsets.UTF_8));
        // JWT의 ES256 서명은 DER이 아니라 r과 s를 이어 붙인 64바이트다
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initSign(key);
        signature.update((header + "." + claims).getBytes(StandardCharsets.US_ASCII));
        return header + "." + claims + "." + encode(signature.sign());
    }
}

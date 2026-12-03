package app.retrievo.reminder;

/**
 * 브라우저 하나에 웹 푸시 알림을 보낸다. 운영은 {@link VapidPushSender}, 테스트는 가짜로 바꿔 끼운다.
 * VAPID 키가 없으면 enabled가 false이고, 서버는 뜨지만 알림은 보내지 않는다
 */
public interface PushSender {

    /** 알림을 보낼 수 있는지. false면 화면은 알림 켜기를 보여 주지 않는다 */
    boolean enabled();

    /** 브라우저가 구독할 때 쓰는 VAPID 공개 키 (base64url). 꺼져 있으면 빈 문자열 */
    String publicKey();

    Result send(Target target, String payload);

    /** 브라우저가 푸시 서비스에서 받아 온 구독 정보. p256dh와 auth는 base64url이다 */
    record Target(String endpoint, String p256dh, String auth) {
    }

    enum Result {
        SENT,
        /** 푸시 서비스가 없는 구독이라고 답했다 (404, 410). 사용자가 알림을 껐거나 브라우저를 지웠다. 구독을 지운다 */
        GONE,
        /** 그 밖의 실패. 구독은 두고 다음 날 다시 보낸다 */
        FAILED
    }
}

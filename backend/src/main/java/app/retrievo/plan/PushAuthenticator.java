package app.retrievo.plan;

/**
 * 실시간 알림을 보낸 쪽이 우리 Pub/Sub 푸시 구독인지 확인한다. 이 주소는 로그인 없이 열려 있어서 반드시 확인한다.
 * 운영은 {@link GooglePushAuthenticator}, 테스트는 가짜로 바꿔 끼운다
 */
public interface PushAuthenticator {

    /** Authorization 헤더 값. 믿을 수 있으면 true */
    boolean verify(String authorizationHeader);
}

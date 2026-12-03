package app.retrievo.reminder;

/**
 * 알림 발송을 부른 쪽이 우리 Cloud Scheduler 작업인지 확인한다. 이 주소는 로그인 없이 열려 있어서 반드시 확인한다.
 * 운영은 {@link GoogleReminderCaller}, 테스트는 가짜로 바꿔 끼운다 (결제 알림의 PushAuthenticator와 같은 방식)
 */
public interface ReminderCaller {

    /** Authorization 헤더 값. 믿을 수 있으면 true */
    boolean verify(String authorizationHeader);
}

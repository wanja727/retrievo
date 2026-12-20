package app.retrievo.feedback;

/**
 * 의견의 처리 결과를 보낸 쪽이 우리 GitHub Actions 작업인지 확인한다. 이 주소는 로그인 없이 열려 있어서 반드시 확인한다.
 * 운영은 {@link GitHubFeedbackResultsCaller}, 통합 테스트는 가짜로 바꿔 끼운다 (알림 발송의 ReminderCaller와 같은 방식)
 */
public interface FeedbackResultsCaller {

    /** Authorization 헤더 값. 믿을 수 있으면 true */
    boolean verify(String authorizationHeader);
}

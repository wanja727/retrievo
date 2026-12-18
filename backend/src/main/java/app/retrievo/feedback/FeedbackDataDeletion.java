package app.retrievo.feedback;

import app.retrievo.auth.UserDataOwner;
import org.springframework.stereotype.Component;

/** 계정을 지울 때 이 사용자가 남긴 의견과, 의견을 물었다는 표시를 지운다. 의견에는 직접 적은 글과 그때의 답이 들어 있다 */
@Component
class FeedbackDataDeletion implements UserDataOwner {

    private final Feedbacks feedbacks;
    private final FeedbackAsks asks;

    FeedbackDataDeletion(Feedbacks feedbacks, FeedbackAsks asks) {
        this.feedbacks = feedbacks;
        this.asks = asks;
    }

    @Override
    public void deleteUserData(long userId) {
        feedbacks.deleteOf(userId);
        asks.deleteOf(userId);
    }
}

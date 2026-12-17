package app.retrievo.feedback;

import app.retrievo.auth.UserDataOwner;
import org.springframework.stereotype.Component;

/** 계정을 지울 때 이 사용자가 남긴 의견을 지운다. 의견에는 직접 적은 글과 그때의 답이 들어 있다 */
@Component
class FeedbackDataDeletion implements UserDataOwner {

    private final Feedbacks feedbacks;

    FeedbackDataDeletion(Feedbacks feedbacks) {
        this.feedbacks = feedbacks;
    }

    @Override
    public void deleteUserData(long userId) {
        feedbacks.deleteOf(userId);
    }
}

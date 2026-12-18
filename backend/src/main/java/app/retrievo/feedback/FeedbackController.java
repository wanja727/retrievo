package app.retrievo.feedback;

import app.retrievo.auth.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 의견 남기기. 레슨 본문과 문제에서 적거나, 레슨과 상관없이 "나 > 의견 보내기"에서 적는다. 로그인한 사람만 남긴다: 로그인 없이 받으면 누구나 글을 쌓을 수 있는 주소가 된다.
 * 운영자가 운영 화면에서 보고 상태를 바꾸고 답을 단다 (AdminFeedbackController). 보낸 사람은 자기 의견의 상태와 답만 본다
 */
@RestController
class FeedbackController {

    private final Feedbacks feedbacks;
    private final FeedbackAsks asks;

    FeedbackController(Feedbacks feedbacks, FeedbackAsks asks) {
        this.feedbacks = feedbacks;
        this.asks = asks;
    }

    /**
     * questionVersionId(문제), coreQuestionId(핵심 질문), lessonKey와 section(레슨 본문의 구역) 가운데 하나로 대상을 가리킨다.
     * surface가 APP이면 대상이 없고, category를 꼭 고른다 (SERVICE, LESSON_REQUEST, INTERVIEW).
     * 다른 자리의 category는 고르지 않으면 OTHER다. context는 화면이 본 그때의 상황이다 (내 답, 판정 같은 것)
     */
    record FeedbackRequest(
            @NotNull Feedbacks.Surface surface,
            Feedbacks.Category category,
            @NotBlank @Size(max = Feedbacks.MAX_MESSAGE_LENGTH) String message,
            Long questionVersionId,
            Long coreQuestionId,
            @Size(max = 100) String lessonKey,
            @Size(max = 50) String section,
            Map<String, String> context) {
    }

    record Created(long id) {
    }

    /** 내가 보낸 의견과 처리한 결과. 새 것부터 */
    @GetMapping("/api/me/feedback")
    List<Feedbacks.Mine> mine(@CurrentUser long userId) {
        return feedbacks.mine(userId);
    }

    /** moment: 지금 물을 때. 물을 것이 없으면 null */
    record Ask(FeedbackAsks.Moment moment) {
    }

    /** 복습을 마친 화면에서 써 보니 어땠는지 물을 때인지 */
    @GetMapping("/api/me/feedback/ask")
    Ask ask(@CurrentUser long userId) {
        return new Ask(asks.due(userId));
    }

    /** 물었다고 남긴다. 화면에 질문이 보이면 부른다. 답하지 않아도 다시 묻지 않는다 */
    @PutMapping("/api/me/feedback/ask/{moment}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void asked(@CurrentUser long userId, @PathVariable FeedbackAsks.Moment moment) {
        asks.markAsked(userId, moment);
    }

    @PostMapping("/api/me/feedback")
    @ResponseStatus(HttpStatus.CREATED)
    Created add(@CurrentUser long userId, @Valid @RequestBody FeedbackRequest request) {
        return new Created(feedbacks.add(userId, new Feedbacks.NewFeedback(request.surface(), request.category(),
                request.message(), request.questionVersionId(), request.coreQuestionId(), request.lessonKey(),
                request.section(), request.context())));
    }
}

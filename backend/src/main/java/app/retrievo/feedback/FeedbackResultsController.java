package app.retrievo.feedback;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 의견의 처리 결과를 한 번에 받는다. 에이전트가 의견을 처리한 뒤 GitHub Actions 작업(feedback-results.yml)으로 보낸다 (docs/ops-records.md).
 * 이 통로로는 상태와 답만 바꾼다. 의견의 내용은 읽을 수 없다
 */
@RestController
class FeedbackResultsController {

    /** 한 번에 받는 수. 운영 화면에서 한꺼번에 넘기는 의견보다 넉넉하다 */
    static final int MAX_RESULTS = 100;

    private final Feedbacks feedbacks;
    private final FeedbackResultsCaller caller;
    private final ObjectMapper json;

    FeedbackResultsController(Feedbacks feedbacks, FeedbackResultsCaller caller, ObjectMapper json) {
        this.feedbacks = feedbacks;
        this.caller = caller;
        this.json = json;
    }

    record ResultsRequest(List<Feedbacks.Result> results) {
    }

    record Applied(int applied) {
    }

    /** 하나라도 잘못되면 아무것도 바꾸지 않는다. 본문은 보낸 쪽을 확인한 뒤에 읽는다 */
    @PostMapping("/api/feedback/results")
    Applied apply(@RequestHeader(value = "Authorization", required = false) String authorization,
            HttpServletRequest request) {
        if (!caller.verify(authorization)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "확인할 수 없는 호출이다");
        }
        ResultsRequest body;
        try {
            body = json.readValue(request.getInputStream(), ResultsRequest.class);
        } catch (IOException e) {
            body = null;
        }
        if (body == null || body.results() == null || body.results().isEmpty() || body.results().size() > MAX_RESULTS
                || body.results().stream().anyMatch(result -> result == null || result.status() == null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "results에 id와 status(OPEN, DONE, DISMISSED)를 1건부터 %d건까지 적는다".formatted(MAX_RESULTS));
        }
        feedbacks.markAll(body.results());
        return new Applied(body.results().size());
    }
}

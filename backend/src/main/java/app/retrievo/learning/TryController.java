package app.retrievo.learning;

import app.retrievo.content.QuestionCatalog;
import app.retrievo.content.QuestionCatalog.GradableQuestion;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 로그인 없이 둘러보기. 레슨의 배운 날 문제를 채점만 하고 아무것도 저장하지 않는다.
 * 처음 온 사람과 스토어 심사자가 카카오 로그인 전에 앱이 하는 일을 볼 수 있게 한다.
 * 복습에만 쓰는 문제의 정답은 내주지 않는다 (배운 날 문제만).
 */
@RestController
public class TryController {

    private final QuestionCatalog catalog;

    TryController(QuestionCatalog catalog) {
        this.catalog = catalog;
    }

    public record TryRequest(@NotNull Long questionVersionId, @NotBlank String selected) {
    }

    /** 로그인한 제출과 같은 모양으로 돌려준다. 저장하지 않으므로 submissionId와 retrievals는 0이다 */
    @PostMapping("/api/try/answers")
    public SubmissionResult answer(@Valid @RequestBody TryRequest request) {
        GradableQuestion question = catalog.findGradable(request.questionVersionId())
                .filter(GradableQuestion::lessonDay)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "둘러보기에서 풀 수 있는 문제가 아니다"));
        String selected = Grading.normalize(question, request.selected());
        return new SubmissionResult(0, selected.equals(question.answer()), selected, question.answer(),
                question.explanation(), question.sourceUrl(), false, null, 0, null);
    }
}

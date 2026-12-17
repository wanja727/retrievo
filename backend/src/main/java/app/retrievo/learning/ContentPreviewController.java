package app.retrievo.learning;

import app.retrievo.admin.AdminAccess;
import app.retrievo.content.QuestionCatalog;
import app.retrievo.content.QuestionCatalog.GradableQuestion;
import app.retrievo.learning.ExplanationService.ExplanationRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 관리자의 콘텐츠 둘러보기(/admin/content). 운영자의 학습 진행과 상관없이 모든 레슨의 핵심 질문과 문제를 열어 보고,
 * 학습자와 같은 화면으로 풀어 본다. 의견이 들어온 문제를 눈으로 확인하는 데 쓴다.
 * 풀어 본 답은 채점만 하고 학습 기록에 남기지 않는다 (둘러보기 {@link TryController}와 같다): 제출과 복습 일정 어디에도 없다.
 * 글로 낸 답이 채점 모델을 부르면 쓴 토큰만 남겨 운영 지표의 채점 비용에 넣는다 (preview_grading).
 * 그래서 운영자가 아무리 풀어 봐도 자신의 학습 기록과 복습 일정이 바뀌지 않는다.
 * 관리자가 아니면 모두 없는 주소와 같은 404다. 본문도 관리자인지 본 뒤에 직접 읽는다 (admin 패키지의 관리자 API와 같은 이유).
 * 채점 도우미가 learning 안에 있어서 이 패키지에 둔다
 */
@RestController
class ContentPreviewController {

    private final AdminAccess access;
    private final ContentPreview content;
    private final QuestionCatalog catalog;
    private final ExplanationService explanations;
    private final ObjectMapper json;

    ContentPreviewController(AdminAccess access, ContentPreview content, QuestionCatalog catalog,
            ExplanationService explanations, ObjectMapper json) {
        this.access = access;
        this.content = content;
        this.catalog = catalog;
        this.explanations = explanations;
        this.json = json;
    }

    @RequestMapping("/api/admin/content")
    ResponseEntity<List<ContentPreview.LessonContent>> lessons(HttpServletRequest request) throws Exception {
        only(request, HttpMethod.GET);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(content.lessons());
    }

    record AnswerRequest(Long questionVersionId, String selected) {
    }

    /** 문제를 풀어 본다. 숨긴 문제도 채점한다. 학습자의 제출과 같은 모양이고, 저장하지 않으므로 submissionId와 retrievals는 0이다 */
    @RequestMapping("/api/admin/content/answers")
    ResponseEntity<SubmissionResult> answer(HttpServletRequest request) throws Exception {
        only(request, HttpMethod.POST);
        AnswerRequest body = read(request, AnswerRequest.class);
        if (body == null || body.questionVersionId() == null || body.selected() == null || body.selected().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "questionVersionId와 selected를 보낸다");
        }
        GradableQuestion question = catalog.findAnswered(body.questionVersionId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "자동 채점하는 문제가 아니다"));
        String selected = Grading.normalize(question, body.selected());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new SubmissionResult(0,
                selected.equals(question.answer()), selected, question.answer(), question.explanation(),
                question.sourceUrl(), false, null, 0, null));
    }

    /** 핵심 질문에 답해 본다 (빈칸, 스스로 체크, 글). 학습자의 결과와 같은 모양이고 id는 0, review와 record는 null이다 */
    @RequestMapping("/api/admin/content/explanations")
    ResponseEntity<ExplanationService.Result> explain(HttpServletRequest request) throws Exception {
        long adminId = only(request, HttpMethod.POST);
        ExplanationRequest body = read(request, ExplanationRequest.class);
        if (body == null || body.coreQuestionId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "coreQuestionId를 보낸다");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(explanations.preview(adminId, body));
    }

    private <T> T read(HttpServletRequest request, Class<T> type) {
        try {
            return json.readValue(request.getInputStream(), type);
        } catch (IOException e) {
            return null;
        }
    }

    /** 관리자가 아니면 404. 관리자라도 메서드가 다르면 405 */
    private long only(HttpServletRequest request, HttpMethod method) throws Exception {
        long adminId = access.require(request);
        if (!method.matches(request.getMethod())) {
            throw new HttpRequestMethodNotSupportedException(request.getMethod(), List.of(method.name()));
        }
        return adminId;
    }
}

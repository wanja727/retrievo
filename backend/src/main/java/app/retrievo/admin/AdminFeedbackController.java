package app.retrievo.admin;

import app.retrievo.feedback.Feedbacks;
import jakarta.servlet.http.HttpServletRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 운영 화면의 의견 목록(/admin/feedback). 학습자가 남긴 의견을 꺼내 보고, 본 의견의 상태를 바꾼다.
 * 관리자 API 가운데 쓰는 것은 이 상태 바꾸기 하나다 (지표는 읽기만 한다, {@link AdminController}):
 * 어느 의견을 이미 작업으로 넘겼는지가 남아야 같은 의견을 두 번 넘기지 않는다. 바꾸는 값은 상태뿐이고 되돌릴 수 있다.
 * 관리자가 아니면 모두 없는 주소와 같은 404다. 메서드를 묶지 않고 관리자인지부터 보는 이유도 AdminController와 같다
 */
@RestController
class AdminFeedbackController {

    private final AdminAccess access;
    private final Feedbacks feedbacks;
    private final ObjectMapper json;

    AdminFeedbackController(AdminAccess access, Feedbacks feedbacks, ObjectMapper json) {
        this.access = access;
        this.feedbacks = feedbacks;
        this.json = json;
    }

    @RequestMapping("/api/admin/feedback")
    ResponseEntity<List<Feedbacks.Row>> list(HttpServletRequest request) throws Exception {
        only(request, HttpMethod.GET);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(feedbacks.list());
    }

    record StatusRequest(Feedbacks.Status status) {
    }

    /**
     * 본문은 관리자인지 본 뒤에 직접 읽는다. 스프링이 먼저 읽게 두면 관리자가 아닌 사람이 잘못된 본문을 보냈을 때
     * 404 대신 400을 받아 주소가 있다는 것이 드러난다
     */
    @RequestMapping("/api/admin/feedback/{id}/status")
    ResponseEntity<Void> mark(@PathVariable long id, HttpServletRequest request) throws Exception {
        only(request, HttpMethod.PUT);
        Feedbacks.Status status;
        try {
            status = json.readValue(request.getInputStream(), StatusRequest.class).status();
        } catch (IOException e) {
            status = null;
        }
        if (status == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "status는 OPEN, DONE, DISMISSED 가운데 하나다");
        }
        if (!feedbacks.mark(id, status)) {
            throw new NoResourceFoundException(HttpMethod.PUT, request.getRequestURI().substring(1));
        }
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    /** 관리자가 아니면 404. 관리자라도 메서드가 다르면 405 */
    private void only(HttpServletRequest request, HttpMethod method) throws Exception {
        access.require(request);
        if (!method.matches(request.getMethod())) {
            throw new HttpRequestMethodNotSupportedException(request.getMethod(), List.of(method.name()));
        }
    }
}

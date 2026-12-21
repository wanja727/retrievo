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
 * 관리자 API 가운데 쓰는 것은 이 상태와 답 하나다 (지표는 읽기만 한다, {@link AdminController}):
 * 어느 의견을 이미 작업으로 넘겼는지가 남아야 같은 의견을 두 번 넘기지 않는다. 바꾸는 값은 상태와, 보낸 사람에게 보여 줄 한 줄 답뿐이고 되돌릴 수 있다.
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

    /**
     * status: OPEN(기본), CLOSED, ALL. category: 갈래 하나, 없으면 모두. page: 1부터. size: 한 페이지의 수(기본 30, 300까지).
     * 값은 관리자인지 본 뒤에 읽는다 (아래 mark와 같은 이유)
     */
    @RequestMapping("/api/admin/feedback")
    ResponseEntity<Feedbacks.Page> list(HttpServletRequest request) throws Exception {
        only(request, HttpMethod.GET);
        Feedbacks.StatusFilter status = parse(Feedbacks.StatusFilter.class, request.getParameter("status"),
                Feedbacks.StatusFilter.OPEN);
        Feedbacks.Category category = parse(Feedbacks.Category.class, request.getParameter("category"), null);
        int page = number(request.getParameter("page"), 1, 1, Integer.MAX_VALUE / Feedbacks.MAX_PAGE_SIZE);
        int size = number(request.getParameter("size"), Feedbacks.PAGE_SIZE, 1, Feedbacks.MAX_PAGE_SIZE);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(feedbacks.page(status, category, page, size));
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value, E otherwise) {
        if (value == null || value.isBlank()) {
            return otherwise;
        }
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "알 수 없는 값이다: " + value);
        }
    }

    private static int number(String value, int otherwise, int min, int max) {
        if (value == null || value.isBlank()) {
            return otherwise;
        }
        try {
            int n = Integer.parseInt(value);
            if (n >= min && n <= max) {
                return n;
            }
        } catch (NumberFormatException e) {
            // 아래에서 400
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "%d부터 %d까지의 수다: %s".formatted(min, max, value));
    }

    /** reply: 보낸 사람에게 보여 줄 답. 없어도 된다 */
    record StatusRequest(Feedbacks.Status status, String reply) {
    }

    /**
     * 본문은 관리자인지 본 뒤에 직접 읽는다. 스프링이 먼저 읽게 두면 관리자가 아닌 사람이 잘못된 본문을 보냈을 때
     * 404 대신 400을 받아 주소가 있다는 것이 드러난다
     */
    @RequestMapping("/api/admin/feedback/{id}/status")
    ResponseEntity<Void> mark(@PathVariable long id, HttpServletRequest request) throws Exception {
        only(request, HttpMethod.PUT);
        StatusRequest body;
        try {
            body = json.readValue(request.getInputStream(), StatusRequest.class);
        } catch (IOException e) {
            body = null;
        }
        if (body == null || body.status() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "status는 OPEN, DONE, DISMISSED 가운데 하나다");
        }
        if (!feedbacks.mark(id, body.status(), body.reply())) {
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

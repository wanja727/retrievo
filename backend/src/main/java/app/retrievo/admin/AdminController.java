package app.retrievo.admin;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 운영 지표 화면(/admin)의 API. 읽기만 한다. 쓰기 기능은 두지 않는다 (이용권과 환불은 SQL과 Play Console로 한다).
 * 학습자가 남긴 의견의 상태를 바꾸는 것만 따로 있다 ({@link AdminFeedbackController}).
 * 관리자가 아니면 모두 없는 주소와 같은 404다 ({@link AdminAccess}). 응답은 어디에도 캐시하지 않는다.
 * 메서드를 GET으로 묶지 않고 관리자인지부터 본다. GET으로 묶으면 다른 메서드로 보낸 요청이 404 대신 405를 받아 주소가 있다는 것이 드러난다
 */
@RestController
class AdminController {

    private final AdminAccess access;
    private final AdminMetrics metrics;

    AdminController(AdminAccess access, AdminMetrics metrics) {
        this.access = access;
        this.metrics = metrics;
    }

    /** 관리자인지만 확인한다. 프론트가 /admin 화면을 열기 전에 부른다 (아니면 화면도 404) */
    @RequestMapping("/api/admin/access")
    ResponseEntity<Void> access(HttpServletRequest request) throws Exception {
        readOnly(request);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @RequestMapping("/api/admin/metrics")
    ResponseEntity<AdminMetrics.Metrics> metrics(HttpServletRequest request) throws Exception {
        readOnly(request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(metrics.metrics(access.adminIds()));
    }

    /** 채점 정정 한 건의 가려 둔 닉네임과 답. 화면에서 그 건을 열 때만 부른다 */
    @RequestMapping("/api/admin/point-overrides/{id}")
    ResponseEntity<AdminMetrics.OverrideDetail> overrideDetail(@PathVariable long id, HttpServletRequest request)
            throws Exception {
        readOnly(request);
        AdminMetrics.OverrideDetail detail = metrics.overrideDetail(id)
                .orElseThrow(() -> new NoResourceFoundException(HttpMethod.GET, request.getRequestURI().substring(1)));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(detail);
    }

    /** 관리자가 아니면 404. 관리자라도 GET이 아니면 405 */
    private void readOnly(HttpServletRequest request) throws Exception {
        access.require(request);
        if (!HttpMethod.GET.matches(request.getMethod())) {
            throw new HttpRequestMethodNotSupportedException(request.getMethod(), List.of("GET"));
        }
    }
}

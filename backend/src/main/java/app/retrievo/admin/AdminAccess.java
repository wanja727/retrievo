package app.retrievo.admin;

import app.retrievo.auth.CurrentUserResolver;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 운영 지표 화면의 관리자 판별. 관리자는 운영자 한 명이라 DB 칸 대신 환경 변수 RETRIEVO_ADMIN_USER_IDS로 정한다
 * (쉼표로 나눈 사용자 id). 비어 있으면 아무도 관리자가 아니다.
 * 관리자가 아니거나 로그인하지 않았으면 없는 주소와 똑같은 404를 준다. 관리자 화면이 있다는 것을 드러내지 않는다
 */
@Component
public class AdminAccess {

    private final CurrentUserResolver users;
    private final List<Long> adminIds;

    AdminAccess(CurrentUserResolver users, @Value("${retrievo.admin.user-ids:}") String adminIds) {
        this.users = users;
        this.adminIds = parse(adminIds);
    }

    /** 잘못 적은 값은 서버를 띄우지 않고 알린다. 조용히 무시하면 관리자 화면이 왜 404인지 찾기 어렵다 */
    static List<Long> parse(String raw) {
        return Arrays.stream(raw.split("[,\\s]+"))
                .filter(s -> !s.isBlank())
                .map(s -> {
                    try {
                        return Long.parseLong(s);
                    } catch (NumberFormatException e) {
                        throw new IllegalStateException("RETRIEVO_ADMIN_USER_IDS에 사용자 id가 아닌 값이 있다: " + s, e);
                    }
                })
                .distinct()
                .toList();
    }

    /** 관리자 사용자 id. 지표에서 운영자 자신의 학습 기록을 뺄 때 쓴다 */
    List<Long> adminIds() {
        return adminIds;
    }

    /** 관리자면 그 사용자 id, 아니면 없는 주소와 같은 404. 다른 모듈의 관리자 API도 쓴다 (learning의 콘텐츠 미리보기) */
    public long require(HttpServletRequest request) throws NoResourceFoundException {
        return users.find(request)
                .filter(adminIds::contains)
                .orElseThrow(() -> new NoResourceFoundException(HttpMethod.valueOf(request.getMethod()),
                        request.getRequestURI().substring(1)));
    }
}

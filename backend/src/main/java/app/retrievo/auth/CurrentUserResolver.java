package app.retrievo.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.server.ResponseStatusException;

/**
 * {@link CurrentUser} 파라미터에 로그인한 사용자 id를 넣는다. 로그인하지 않았으면 401.
 * <ol>
 *   <li>카카오, Google, 네이버로 로그인한 세션이 있으면 그 사용자 ({@link RetrievoUser})</li>
 *   <li>retrievo.auth.dev-header=true(로컬·테스트)일 때만 X-Dev-User-Id 헤더의 사용자. 운영에서는 꺼져 있다</li>
 * </ol>
 */
@Component
public class CurrentUserResolver implements HandlerMethodArgumentResolver {

    static final String HEADER = "X-Dev-User-Id";

    private final boolean devHeaderEnabled;
    private final JdbcClient jdbc;

    public CurrentUserResolver(@Value("${retrievo.auth.dev-header:false}") boolean devHeaderEnabled, JdbcClient jdbc) {
        this.devHeaderEnabled = devHeaderEnabled;
        this.jdbc = jdbc;
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.hasParameterAnnotation(CurrentUser.class);
    }

    @Override
    public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
            NativeWebRequest request, WebDataBinderFactory binderFactory) {
        return find(request.getHeader(HEADER))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "로그인이 필요하다"));
    }

    /**
     * 로그인한 사용자 id. 로그인하지 않았으면 비어 있다.
     * 401 대신 다른 응답을 줄 곳(관리자 화면은 404)에서 쓴다
     */
    public Optional<Long> find(HttpServletRequest request) {
        return find(request.getHeader(HEADER));
    }

    private Optional<Long> find(String devHeader) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof RetrievoUser user && exists(user.userId())) {
            return Optional.of(user.userId());
        }
        if (!devHeaderEnabled || devHeader == null) {
            return Optional.empty();
        }
        try {
            long userId = Long.parseLong(devHeader);
            return exists(userId) ? Optional.of(userId) : Optional.empty();
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private boolean exists(long userId) {
        return jdbc.sql("select exists (select 1 from users where id = ?)")
                .param(userId)
                .query(Boolean.class)
                .single();
    }
}

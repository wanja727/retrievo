package app.retrievo.auth;

import app.retrievo.common.ServiceDates;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** "나" 화면의 프로필. 로그인 수단(카카오 등)이 붙으면 연결된 계정도 여기에 더한다 (ADR-010) */
@RestController
public class MeController {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final AccountDeletion deletion;

    MeController(JdbcClient jdbc, Clock clock, AccountDeletion deletion) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.deletion = deletion;
    }

    /** joinedOn: 가입한 서비스 날짜(KST 04시 기준). days: 가입한 날을 1일째로 센 오늘 */
    public record Me(long id, String nickname, LocalDate joinedOn, long days) {
    }

    /**
     * 계정을 지운다. 학습 기록까지 모두 지우고 되돌릴 수 없다. 이 요청의 세션도 끝낸다.
     * 화면이 한 번 더 확인한 뒤에 부른다
     */
    @DeleteMapping("/api/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@CurrentUser long userId, HttpServletRequest request) {
        deletion.delete(userId);
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
    }

    @GetMapping("/api/me")
    public Me me(@CurrentUser long userId) {
        LocalDate today = ServiceDates.today(clock);
        return jdbc.sql("select id, nickname, created_at from users where id = ?")
                .param(userId)
                .query((rs, n) -> {
                    LocalDate joined = ServiceDates.of(rs.getTimestamp("created_at").toInstant());
                    return new Me(rs.getLong("id"), rs.getString("nickname"), joined,
                            ChronoUnit.DAYS.between(joined, today) + 1);
                })
                .single();
    }
}

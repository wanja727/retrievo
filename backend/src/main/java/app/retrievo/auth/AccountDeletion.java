package app.retrievo.auth;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 계정 삭제 (스토어 정책상 앱 안에서 탈퇴할 수 있어야 한다). 되돌릴 수 없다.
 * 다른 모듈의 학습 기록을 먼저 지우고, 로그인 연결과 사용자, 그 사용자의 모든 로그인 세션을 지운다.
 * 같은 카카오 계정으로 다시 로그인하면 새 사용자로 처음부터 시작한다.
 */
@Service
public class AccountDeletion {

    private final List<UserDataOwner> owners;
    private final JdbcClient jdbc;

    AccountDeletion(List<UserDataOwner> owners, JdbcClient jdbc) {
        this.owners = owners;
        this.jdbc = jdbc;
    }

    @Transactional
    public void delete(long userId) {
        owners.forEach(owner -> owner.deleteUserData(userId));
        jdbc.sql("delete from user_identity where user_id = ?").param(userId).update();
        jdbc.sql("delete from users where id = ?").param(userId).update();
        // 다른 기기에 남은 로그인도 끝낸다. 세션의 principal_name은 사용자 id다 (RetrievoUser.getName)
        jdbc.sql("delete from spring_session where principal_name = ?").param(Long.toString(userId)).update();
    }
}

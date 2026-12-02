package app.retrievo.plan;

import app.retrievo.auth.UserDataOwner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 계정을 지울 때 이용권 기록도 지운다.
 * 스토어 결제를 붙이면 결제 기록은 전자상거래법에 따라 따로 보관해야 하므로, 그때 이 처리와 개인정보처리방침을 함께 고친다
 */
@Component
class PlanDataDeletion implements UserDataOwner {

    private final JdbcClient jdbc;

    PlanDataDeletion(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void deleteUserData(long userId) {
        jdbc.sql("delete from plan_grant where user_id = ?").param(userId).update();
    }
}

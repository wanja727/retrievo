package app.retrievo.plan;

import app.retrievo.auth.UserDataOwner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 계정을 지울 때의 이용권. 운영자가 직접 준 이용권은 지우고, 스토어 결제로 생긴 이용권은 결제 기록으로 남기되
 * 사용자와의 연결(user_id)을 끊는다 (전자상거래법의 대금결제 기록 5년 보관, 개인정보처리방침 3번).
 * 남은 줄에는 구매 토큰, 상품, 기간, 주문번호만 있고 사람을 알아볼 정보는 없다
 */
@Component
class PlanDataDeletion implements UserDataOwner {

    private final JdbcClient jdbc;

    PlanDataDeletion(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void deleteUserData(long userId) {
        jdbc.sql("delete from plan_grant where user_id = ? and source = 'MANUAL'").param(userId).update();
        jdbc.sql("update plan_grant set user_id = null, updated_at = now() where user_id = ? and source = 'PLAY'")
                .param(userId).update();
    }
}

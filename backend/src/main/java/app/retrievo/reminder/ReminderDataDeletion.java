package app.retrievo.reminder;

import app.retrievo.auth.UserDataOwner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** 계정을 지울 때 이 사용자의 알림 구독과 알림 설정을 지운다 */
@Component
class ReminderDataDeletion implements UserDataOwner {

    private final JdbcClient jdbc;

    ReminderDataDeletion(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void deleteUserData(long userId) {
        jdbc.sql("delete from push_subscription where user_id = ?").param(userId).update();
        jdbc.sql("delete from reminder_setting where user_id = ?").param(userId).update();
    }
}

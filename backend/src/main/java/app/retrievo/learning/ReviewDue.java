package app.retrievo.learning;

import app.retrievo.plan.Plans;
import java.time.LocalDate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 오늘의 복습이 얼마나 남았는지. 오늘 화면과 복습 알림이 같은 계산을 쓴다.
 * 복습은 핵심 질문 단위다 (ADR-027). 요금제 범위 안의 질문만 세고, 하루 한도를 넘는 것은 다음 날로 넘기므로 세지 않는다
 */
@Component
public class ReviewDue {

    private final JdbcClient jdbc;
    private final Plans plans;

    ReviewDue(JdbcClient jdbc, Plans plans) {
        this.jdbc = jdbc;
        this.plans = plans;
    }

    /** done: 오늘 끝낸 복습 수. due: 오늘 더 할 복습 수 */
    public record Today(int done, int due) {
    }

    public Today of(long userId, LocalDate today) {
        int done = jdbc.sql("select count(*) from review_check where user_id = ? and service_date = ?")
                .params(userId, today).query(Integer.class).single();
        int waiting = jdbc.sql("""
                        select count(*)
                        from core_question_progress p join core_question c on c.id = p.core_question_id
                        where p.user_id = ? and p.due_date <= ? and c.active
                        """ + ReviewScope.of(plans.access(userId)).filter("c.id"))
                .params(userId, today).query(Integer.class).single();
        return new Today(done, Math.min(waiting, Math.max(0, CoreQuestionSchedule.DAILY_LIMIT - done)));
    }
}

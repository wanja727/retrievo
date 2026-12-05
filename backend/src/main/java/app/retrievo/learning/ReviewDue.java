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

    /** lessonTitle: 오늘 복습에서 처음 나올 질문의 레슨 제목. dueDate: 기다리는 복습 가운데 가장 오래된 날 */
    public record First(String lessonTitle, LocalDate dueDate) {
    }

    /**
     * 오늘 복습에서 처음 나올 질문과 가장 오래 밀린 날. 복습 알림의 문구에 쓴다. 기다리는 복습이 없으면 null.
     * 고르는 순서는 오늘의 복습 목록({@link CoreQuestionProgresses})과 같다: 놓친 질문 먼저, 그다음 오래 기다린 순.
     * 목록은 고른 질문을 레슨별로 모으지만 레슨은 처음 나온 자리를 지켜서, 처음 나올 레슨은 여기서 고른 것과 같다
     */
    public First first(long userId, LocalDate today) {
        String from = """
                from core_question_progress p join core_question c on c.id = p.core_question_id
                join lesson l on l.id = c.lesson_id join unit u on u.id = l.unit_id
                where p.user_id = ? and p.due_date <= ? and c.active
                """ + ReviewScope.of(plans.access(userId)).filter("c.id");
        return jdbc.sql("select l.title " + from
                        + " order by (p.misses > 0) desc, p.due_date, u.sort_order, l.sort_order, l.id, c.sort_order"
                        + " limit 1")
                .params(userId, today).query(String.class).optional()
                .map(title -> new First(title, jdbc.sql("select min(p.due_date) " + from)
                        .params(userId, today).query(LocalDate.class).single()))
                .orElse(null);
    }
}

package app.retrievo.feedback;

import app.retrievo.learning.ReviewMilestones;
import java.util.EnumSet;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * 복습을 마친 사람에게 써 보니 어땠는지 묻는 때 (feedback_ask, docs/roadmap.md "의견 보내기").
 *
 * <p>평생 두 번, 때마다 한 번만 묻는다: 첫 3일 복습을 마친 뒤와, 레슨 하나를 18일 복습까지 마친 뒤.
 * 마지막에만 물으면 중간에 그만둔 사람의 이야기를 듣지 못한다. 매일 물으면 복습의 흐름이 끊긴다.
 * 적은 글은 다른 의견과 같은 곳({@link Feedbacks})에 서비스 의견으로 남는다.
 */
@Repository
public class FeedbackAsks {

    private final JdbcClient jdbc;
    private final ReviewMilestones milestones;

    FeedbackAsks(JdbcClient jdbc, ReviewMilestones milestones) {
        this.jdbc = jdbc;
        this.milestones = milestones;
    }

    /** DAY3: 첫 3일 복습을 마친 뒤. DAY18: 레슨 하나를 18일 복습까지 마친 뒤 */
    public enum Moment { DAY3, DAY18 }

    /**
     * 지금 물을 때. 물을 것이 없으면 null.
     * DAY18을 먼저 본다. 그때까지 온 사람에게는 DAY3의 질문이 늦었으므로, 둘을 잇달아 묻지 않는다
     */
    public Moment due(long userId) {
        Set<Moment> asked = asked(userId);
        if (asked.contains(Moment.DAY18)) {
            return null;
        }
        if (milestones.graduatedLesson(userId)) {
            return Moment.DAY18;
        }
        return !asked.contains(Moment.DAY3) && milestones.triedDay3(userId) ? Moment.DAY3 : null;
    }

    /** 물었다고 남긴다. 이미 남겼으면 그대로다 */
    @Transactional
    public void markAsked(long userId, Moment moment) {
        jdbc.sql("insert into feedback_ask (user_id, moment) values (?, ?) on conflict do nothing")
                .params(userId, moment.name()).update();
    }

    void deleteOf(long userId) {
        jdbc.sql("delete from feedback_ask where user_id = ?").param(userId).update();
    }

    private Set<Moment> asked(long userId) {
        Set<Moment> asked = EnumSet.noneOf(Moment.class);
        asked.addAll(jdbc.sql("select moment from feedback_ask where user_id = ?").param(userId)
                .query((rs, n) -> Moment.valueOf(rs.getString("moment"))).list());
        return asked;
    }
}

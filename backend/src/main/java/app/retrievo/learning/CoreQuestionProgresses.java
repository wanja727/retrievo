package app.retrievo.learning;

import app.retrievo.learning.CoreQuestionSchedule.Kind;
import app.retrievo.learning.CoreQuestionSchedule.Next;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 사용자별 핵심 질문의 복습 일정(core_question_progress)과 복습 기록(review_check). 단계 계산은 {@link CoreQuestionSchedule}이 한다.
 * 같은 질문에 답이 동시에 와도 단계가 두 번 바뀌지 않도록 일정 행을 잠그고 바꾼다.
 */
@Repository
class CoreQuestionProgresses {

    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {
    };

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    CoreQuestionProgresses(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /**
     * 핵심 질문 하나. lessonKey는 주제를 뺀 레슨 키, key는 레슨 안의 질문 키(q1)이고 레슨 페이지의 구간 id와 같다.
     * answer와 points는 아직 적지 않은 질문이면 null이다
     */
    record Core(long id, long lessonId, String lessonKey, String lessonTitle, String key, int index, String text,
            String answer, List<String> points) {

        boolean hasPoints() {
            return points != null;
        }
    }

    /** 오늘 복습할 질문. stage는 확인 전 단계(1~4), misses는 연속으로 놓친 횟수 */
    record Due(Core core, int stage, int misses, LocalDate dueDate) {
    }

    /** 잠근 복습 대상 */
    record Scheduled(int stage, int misses, LocalDate dueDate) {
    }

    /** 복습을 반영한 뒤의 상태 */
    record Applied(Next next, int misses) {

        boolean relearn() {
            return CoreQuestionSchedule.relearn(misses);
        }
    }

    /** 배운 날에 이 질문의 문제를 맞혔다. 이미 일정이 있으면 바꾸지 않는다 */
    void learn(long userId, long coreQuestionId, LocalDate today, Instant now) {
        Next next = CoreQuestionSchedule.learned(today);
        jdbc.sql("""
                        insert into core_question_progress
                            (user_id, core_question_id, stage, best_stage, learned_on, due_date, updated_at)
                        values (?, ?, ?, ?, ?, ?, ?)
                        on conflict do nothing
                        """)
                .params(userId, coreQuestionId, next.stage(), next.stage(), today, next.dueDate(), Timestamp.from(now))
                .update();
        syncLesson(userId, coreQuestionId, today, now);
    }

    boolean learned(long userId, long coreQuestionId) {
        return jdbc.sql("""
                        select exists (
                            select 1 from core_question_progress where user_id = ? and core_question_id = ?
                        )
                        """)
                .params(userId, coreQuestionId)
                .query(Boolean.class)
                .single();
    }

    /** 오늘까지 복습이 예정된 질문이면 잠그고 현재 상태를 돌려준다 */
    Optional<Scheduled> lockDue(long userId, long coreQuestionId, LocalDate today) {
        return jdbc.sql("""
                        select stage, misses, due_date from core_question_progress
                        where user_id = ? and core_question_id = ? and due_date <= ?
                        for update
                        """)
                .params(userId, coreQuestionId, today)
                .query((rs, n) -> new Scheduled(rs.getInt("stage"), rs.getInt("misses"),
                        rs.getObject("due_date", LocalDate.class)))
                .optional();
    }

    /** 복습 결과를 일정에 반영하고 복습 기록을 남긴다. 답은 문제 제출이나 설명 답 가운데 하나다 */
    Applied recordCheck(long userId, long coreQuestionId, Scheduled before, boolean passed, Kind kind,
            Long answerSubmissionId, Long explanationAnswerId, LocalDate today, Instant now) {
        Next next = CoreQuestionSchedule.afterCheck(before.stage(), passed, today);
        int misses = passed ? 0 : before.misses() + 1;
        jdbc.sql("""
                        update core_question_progress
                        set stage = ?, best_stage = greatest(best_stage, ?), misses = ?, due_date = ?, updated_at = ?,
                            graduated_at = case when ? then ? else graduated_at end
                        where user_id = ? and core_question_id = ?
                        """)
                .params(next.stage(), next.stage(), misses, next.dueDate(), Timestamp.from(now),
                        next.graduated(), Timestamp.from(now), userId, coreQuestionId)
                .update();
        jdbc.sql("""
                        insert into review_check
                            (user_id, core_question_id, kind, passed, stage_before, stage_after, due_date,
                             answer_submission_id, explanation_answer_id, service_date, checked_at)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """)
                .params(userId, coreQuestionId, kind.name(), passed, before.stage(), next.stage(), before.dueDate(),
                        answerSubmissionId, explanationAnswerId, today, Timestamp.from(now))
                .update();
        syncLesson(userId, coreQuestionId, today, now);
        return new Applied(next, misses);
    }

    /**
     * 레슨 단위의 진행 상태(concept_progress)를 핵심 질문의 일정에 맞춘다.
     * 레슨 목록, 오늘 화면의 로드맵, 기록 화면은 레슨이 어디까지 왔는지를 이 표에서 읽는다.
     * 레슨의 단계는 가장 덜 나아간 질문을 따른다: 3일 확인까지 모두 통과하면 "3일 뒤에도 기억"(2),
     * 7일 확인까지면 3, 모든 질문이 졸업하면 장기 기억(4). 1일 확인은 레슨의 단계를 바꾸지 않는다.
     * 아직 배우는 중인 레슨(0)은 모든 질문을 배웠을 때 학습 완료(1)가 된다.
     * 가장 높이 도달한 단계(best_stage)는 줄지 않는다 (ADR-025)
     */
    private void syncLesson(long userId, long coreQuestionId, LocalDate today, Instant now) {
        jdbc.sql("""
                        with lesson_state as (
                            select c.id as concept_id,
                                   min(coalesce(p.stage, 1)) as lowest,
                                   min(p.due_date) as due,
                                   bool_and(p.user_id is not null) as all_learned
                            from core_question me
                            join concept c on c.lesson_id = me.lesson_id
                            join core_question cq on cq.lesson_id = me.lesson_id and cq.active
                            left join core_question_progress p
                                   on p.core_question_id = cq.id and p.user_id = ?
                            where me.id = ?
                            group by c.id
                        ), target as (
                            select concept_id, due, all_learned,
                                   case when lowest >= 5 then 4 when lowest = 4 then 3 when lowest = 3 then 2
                                        else 1 end as stage
                            from lesson_state
                        )
                        update concept_progress cp
                        set stage = t.stage,
                            best_stage = greatest(cp.best_stage, t.stage),
                            learned_on = coalesce(cp.learned_on, ?),
                            due_date = case when t.stage < 4 then coalesce(t.due, ?) end,
                            graduated_at = case when t.stage = 4 then coalesce(cp.graduated_at, ?)
                                                else cp.graduated_at end,
                            updated_at = ?
                        from target t
                        where cp.user_id = ? and cp.concept_id = t.concept_id
                          and (cp.stage >= 1 or t.all_learned)
                        """)
                .params(userId, coreQuestionId, today, today.plusDays(1), Timestamp.from(now), Timestamp.from(now),
                        userId)
                .update();
    }

    /** 레슨의 기억 기록: 레슨의 개념들이 도달한 가장 높은 단계 가운데 가장 낮은 값. 풀어 본 적이 없으면 0 */
    int lessonBestStage(long userId, long lessonId) {
        return jdbc.sql("""
                        select coalesce(min(coalesce(p.best_stage, 0)), 0)
                        from concept c left join concept_progress p on p.concept_id = c.id and p.user_id = ?
                        where c.lesson_id = ?
                        """)
                .params(userId, lessonId).query(Integer.class).single();
    }

    /** 오늘 이미 복습한 질문 수. 하루 한도에서 뺀다 */
    int checkedToday(long userId, LocalDate today) {
        return jdbc.sql("select count(*) from review_check where user_id = ? and service_date = ?")
                .params(userId, today).query(Integer.class).single();
    }

    /** 오늘까지 복습이 예정된 질문 수 (하루 한도와 상관없이) */
    int dueCount(long userId, LocalDate today) {
        return jdbc.sql("""
                        select count(*)
                        from core_question_progress p join core_question c on c.id = p.core_question_id
                        where p.user_id = ? and p.due_date <= ? and c.active
                        """)
                .params(userId, today).query(Integer.class).single();
    }

    /**
     * 오늘 복습할 질문을 limit개까지. 놓친 질문을 먼저, 그다음 오래 밀린 순으로 준다.
     * 같은 날짜면 레슨 순서와 질문 순서를 따라서, 한 레슨의 질문이 이어서 나온다
     */
    List<Due> due(long userId, LocalDate today, int limit) {
        return jdbc.sql(CORE_SELECT + """
                               , p.stage, p.misses, p.due_date
                        from core_question_progress p
                        join core_question c on c.id = p.core_question_id
                        join lesson l on l.id = c.lesson_id
                        join unit u on u.id = l.unit_id
                        where p.user_id = ? and p.due_date <= ? and c.active
                        order by (p.misses > 0) desc, p.due_date, u.sort_order, l.sort_order, l.id, c.sort_order
                        limit ?
                        """)
                .params(userId, today, limit)
                .query((rs, n) -> new Due(toCore(rs), rs.getInt("stage"), rs.getInt("misses"),
                        rs.getObject("due_date", LocalDate.class)))
                .list();
    }

    /** 쓰이고 있는 핵심 질문 하나 */
    Optional<Core> find(long coreQuestionId) {
        return jdbc.sql(CORE_SELECT + """
                        from core_question c join lesson l on l.id = c.lesson_id
                        where c.id = ? and c.active
                        """)
                .param(coreQuestionId)
                .query((rs, n) -> toCore(rs))
                .optional();
    }

    private static final String CORE_SELECT = """
            select c.id, c.lesson_id, l.external_key as lesson_key, l.title as lesson_title,
                   c.external_key, c.sort_order, c.text, c.answer, c.points
            """;

    private Core toCore(java.sql.ResultSet rs) throws java.sql.SQLException {
        String lessonKey = rs.getString("lesson_key");
        String key = rs.getString("external_key");
        String points = rs.getString("points");
        try {
            return new Core(rs.getLong("id"), rs.getLong("lesson_id"),
                    lessonKey.substring(lessonKey.indexOf('/') + 1), rs.getString("lesson_title"),
                    key.substring(key.lastIndexOf('/') + 1), rs.getInt("sort_order"), rs.getString("text"),
                    rs.getString("answer"), points == null ? null : json.readValue(points, STRING_LIST));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("포인트 JSON을 읽을 수 없다: " + points, e);
        }
    }
}

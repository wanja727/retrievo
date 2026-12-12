package app.retrievo.learning;

import app.retrievo.learning.CoreQuestionSchedule.Kind;
import app.retrievo.learning.CoreQuestionSchedule.Next;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 사용자별 핵심 질문의 복습 일정(core_question_progress)과 복습 기록(review_check). 단계 계산은 {@link CoreQuestionSchedule}이 한다.
 * 같은 질문에 답이 동시에 와도 단계가 두 번 바뀌지 않도록 일정 행을 잠그고 바꾼다.
 * 놓친 것으로 기록된 복습을 학습자의 인정으로 바로잡을 때는 바꾸기 전의 값을 review_check_correction에 남긴다.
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
     * answer와 points는 아직 적지 않은 질문이면 null이다. blanks(빈칸 문장)도 적지 않았으면 null이다
     */
    record Core(long id, long lessonId, String lessonKey, String lessonTitle, String key, int index, String text,
            String answer, List<String> points, List<String> blanks) {

        boolean hasPoints() {
            return points != null;
        }

        /** 빈칸 채우기로 확인할 수 있는가: 줄이 있고 모든 줄에 빈칸이 있다. 빈칸 없는 줄은 답을 먼저 보여 주게 된다 */
        boolean hasBlanks() {
            return blanks != null && !blanks.isEmpty()
                    && blanks.stream().noneMatch(line -> Blanks.answers(line).isEmpty());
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

    /** 이 핵심 질문이 요금제 범위 안인지. 범위 밖이면 새 복습 일정을 잡지 않고 설명 연습도 막는다 */
    boolean inScope(long coreQuestionId, ReviewScope scope) {
        if (scope.all()) {
            return true;
        }
        return jdbc.sql("select exists (select 1 from core_question c where c.id = ?" + scope.filter("c.id") + ")")
                .param(coreQuestionId)
                .query(Boolean.class)
                .single();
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

    /** 오늘까지 복습이 예정된 질문이고 요금제 범위 안이면 잠그고 현재 상태를 돌려준다 */
    Optional<Scheduled> lockDue(long userId, long coreQuestionId, LocalDate today, ReviewScope scope) {
        return jdbc.sql("""
                        select stage, misses, due_date from core_question_progress
                        where user_id = ? and core_question_id = ? and due_date <= ?
                        """ + scope.filter("core_question_id") + """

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
     * 설명 답이 일정에 반영된 복습. stageBefore는 확인 전 단계, serviceDate는 답한 날.
     * latest: 그 질문의 가장 최근 복습인지. 그 뒤에 또 복습했으면 일정은 이미 다음으로 넘어가서 이 복습으로는 바꿀 수 없다
     */
    record Check(long id, int stageBefore, boolean passed, LocalDate serviceDate, boolean latest) {
    }

    /**
     * 설명 답이 일정에 반영된 복습이면 그 질문의 일정을 잠그고 돌려준다. 연습으로 남은 답이면 빈 값이다.
     * 일정 행을 먼저 잠가서, 같은 질문의 다른 답이 동시에 일정을 바꾸지 못하게 한다
     */
    Optional<Check> lockCheck(long userId, long coreQuestionId, long explanationAnswerId) {
        jdbc.sql("select 1 from core_question_progress where user_id = ? and core_question_id = ? for update")
                .params(userId, coreQuestionId).query(Integer.class).optional();
        return jdbc.sql("""
                        select r.id, r.stage_before, r.passed, r.service_date,
                               r.id = (select max(l.id) from review_check l
                                       where l.user_id = r.user_id and l.core_question_id = r.core_question_id)
                                   as latest
                        from review_check r
                        where r.user_id = ? and r.core_question_id = ? and r.explanation_answer_id = ?
                        """)
                .params(userId, coreQuestionId, explanationAnswerId)
                .query((rs, n) -> new Check(rs.getLong("id"), rs.getInt("stage_before"), rs.getBoolean("passed"),
                        rs.getObject("service_date", LocalDate.class), rs.getBoolean("latest")))
                .optional();
    }

    /** 지금의 일정. 복습을 반영한 뒤의 상태와 같은 모양으로 돌려준다 */
    Applied current(long userId, long coreQuestionId) {
        return jdbc.sql("""
                        select stage, misses, due_date from core_question_progress
                        where user_id = ? and core_question_id = ?
                        """)
                .params(userId, coreQuestionId)
                .query((rs, n) -> new Applied(
                        new Next(rs.getInt("stage"), rs.getObject("due_date", LocalDate.class)), rs.getInt("misses")))
                .single();
    }

    /**
     * 놓친 것으로 기록된 복습을 통과로 바로잡는다. 학습자가 빠졌다는 판정을 "맞게 말했어요"로 인정해 모든 포인트가 통과가 되었을 때다.
     * 일정과 복습 기록을 그 복습이 처음부터 통과였을 때의 값으로 바꾼다. 다음 복습 날은 답한 날부터 센다.
     * 바꾸기 전의 값은 review_check_correction에 남겨 두어, 인정을 되돌리면 {@link #revertCheck}가 그대로 돌려놓는다.
     * check는 놓친 것으로 남아 있는, 그 질문의 가장 최근 복습이어야 한다
     */
    void correctCheck(long userId, long coreQuestionId, Check check, LocalDate today, Instant now) {
        jdbc.sql("""
                        insert into review_check_correction
                            (review_check_id, stage, best_stage, misses, due_date, lesson_before, created_at)
                        select ?, p.stage, p.best_stage, p.misses, p.due_date,
                               coalesce((select jsonb_agg(jsonb_build_object('concept_id', cp.concept_id,
                                                'best_stage', cp.best_stage, 'graduated_at', cp.graduated_at))
                                         from core_question me
                                         join concept c on c.lesson_id = me.lesson_id
                                         join concept_progress cp on cp.concept_id = c.id and cp.user_id = p.user_id
                                         where me.id = p.core_question_id), '[]'::jsonb),
                               ?::timestamptz
                        from core_question_progress p
                        where p.user_id = ? and p.core_question_id = ?
                        """)
                .params(check.id(), Timestamp.from(now), userId, coreQuestionId)
                .update();
        Next next = CoreQuestionSchedule.afterCheck(check.stageBefore(), true, check.serviceDate());
        jdbc.sql("""
                        update core_question_progress
                        set stage = ?, best_stage = greatest(best_stage, ?), misses = 0, due_date = ?, updated_at = ?,
                            graduated_at = case when ? then ? else graduated_at end
                        where user_id = ? and core_question_id = ?
                        """)
                .params(next.stage(), next.stage(), next.dueDate(), Timestamp.from(now),
                        next.graduated(), Timestamp.from(now), userId, coreQuestionId)
                .update();
        jdbc.sql("update review_check set passed = true, stage_after = ? where id = ?")
                .params(next.stage(), check.id()).update();
        syncLesson(userId, coreQuestionId, today, now);
    }

    /**
     * {@link #correctCheck}로 바로잡은 복습을 놓친 것으로 되돌린다. 일정과 복습 기록은 바로잡기 전의 값으로 돌아간다.
     * 레슨의 가장 높이 도달한 단계와 졸업 시각도 바로잡기 전의 값으로 돌린다 (평소에는 줄지 않는 값이지만, 잘못 누른 인정으로 오른 것은 기록이 아니다).
     * check는 바로잡은 적이 있는, 그 질문의 가장 최근 복습이어야 한다
     */
    void revertCheck(long userId, long coreQuestionId, Check check, LocalDate today, Instant now) {
        jdbc.sql("""
                        update core_question_progress p
                        set stage = c.stage, best_stage = c.best_stage, misses = c.misses, due_date = c.due_date,
                            graduated_at = null, updated_at = ?
                        from review_check_correction c
                        where c.review_check_id = ? and p.user_id = ? and p.core_question_id = ?
                        """)
                .params(Timestamp.from(now), check.id(), userId, coreQuestionId)
                .update();
        jdbc.sql("""
                        update review_check r set passed = false, stage_after = c.stage
                        from review_check_correction c
                        where c.review_check_id = r.id and r.id = ?
                        """)
                .param(check.id()).update();
        // 레슨의 단계를 먼저 내린 뒤에 가장 높이 도달한 단계를 돌린다 (best_stage는 stage보다 낮을 수 없다)
        syncLesson(userId, coreQuestionId, today, now);
        jdbc.sql("""
                        update concept_progress cp
                        set best_stage = greatest(b.best_stage, cp.stage),
                            graduated_at = case when cp.stage = 4 then cp.graduated_at else b.graduated_at end
                        from review_check_correction c,
                             jsonb_to_recordset(c.lesson_before)
                                 as b(concept_id bigint, best_stage int, graduated_at timestamptz)
                        where c.review_check_id = ? and cp.user_id = ? and cp.concept_id = b.concept_id
                        """)
                .params(check.id(), userId).update();
        jdbc.sql("delete from review_check_correction where review_check_id = ?").param(check.id()).update();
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

    /** 질문이 속한 레슨. 꺼진 질문도 찾는다 */
    long lessonId(long coreQuestionId) {
        return jdbc.sql("select lesson_id from core_question where id = ?")
                .param(coreQuestionId).query(Long.class).single();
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

    /** 오늘까지 복습이 예정된 요금제 범위 안의 질문 수 (하루 한도와 상관없이) */
    int dueCount(long userId, LocalDate today, ReviewScope scope) {
        return jdbc.sql("""
                        select count(*)
                        from core_question_progress p join core_question c on c.id = p.core_question_id
                        where p.user_id = ? and p.due_date <= ? and c.active
                        """ + scope.filter("c.id"))
                .params(userId, today).query(Integer.class).single();
    }

    /**
     * 오늘 복습할 질문을 limit개까지. 놓친 질문을 먼저, 그다음 오래 밀린 순으로 고른다.
     * 고른 질문은 레슨별로 모아 질문 순서대로 준다 ({@link #byLesson})
     */
    List<Due> due(long userId, LocalDate today, int limit, ReviewScope scope) {
        return byLesson(dueByPriority(userId, today, limit, scope));
    }

    /**
     * 고른 질문을 레슨별로 모은다. 한 레슨의 질문은 앞 질문 위에 다음 질문을 쌓는 순서라서,
     * 흩어지거나 뒤집혀 나오면 무엇을 묻는지 알기 어렵다 (2026-12-06).
     * 레슨은 처음 나온 자리를 지킨다: 놓친 질문이 있는 레슨, 오래 밀린 레슨이 여전히 먼저다.
     * 레슨 안에서는 놓쳤는지나 예정일과 상관없이 질문 순서(q1, q2, ...)를 따른다.
     * 무엇을 고를지는 바꾸지 않는다. 하루 한도에 걸려 한 레슨의 질문 일부만 뽑힐 수 있다
     */
    static List<Due> byLesson(List<Due> picked) {
        Map<Long, List<Due>> lessons = new LinkedHashMap<>();
        for (Due due : picked) {
            lessons.computeIfAbsent(due.core().lessonId(), id -> new ArrayList<>()).add(due);
        }
        return lessons.values().stream()
                .flatMap(group -> group.stream().sorted(Comparator.comparingInt((Due due) -> due.core().index())))
                .toList();
    }

    private List<Due> dueByPriority(long userId, LocalDate today, int limit, ReviewScope scope) {
        return jdbc.sql(CORE_SELECT + """
                               , p.stage, p.misses, p.due_date
                        from core_question_progress p
                        join core_question c on c.id = p.core_question_id
                        join lesson l on l.id = c.lesson_id
                        join unit u on u.id = l.unit_id
                        where p.user_id = ? and p.due_date <= ? and c.active
                        """ + scope.filter("c.id") + """

                        order by (p.misses > 0) desc, p.due_date, u.sort_order, l.sort_order, l.id, c.sort_order
                        limit ?
                        """)
                .params(userId, today, limit)
                .query((rs, n) -> new Due(toCore(rs), rs.getInt("stage"), rs.getInt("misses"),
                        rs.getObject("due_date", LocalDate.class)))
                .list();
    }

    /**
     * 카드로 넘겨 볼 질문 하나. unit은 과정 이름.
     * missedOn: since부터 지금까지의 복습에서 마지막으로 놓친 날. 놓친 적이 없으면 null이다. 카드 복습은 이런 질문을 먼저 내고, 따로 모아 볼 수도 있다.
     * learnedOn: 이 질문을 배운 날. 최근에 배운 레슨의 카드를 모을 때 쓴다.
     * marked: 다시 볼 카드로 표시해 둔 질문 (card_mark)
     */
    record Card(Core core, String unit, LocalDate missedOn, LocalDate learnedOn, boolean marked) {
    }

    /**
     * 카드 복습에 낼 질문: 배웠고(졸업한 것도 포함), 포인트와 모범 답이 있고, 요금제 범위 안인 것.
     * 레슨 순서와 질문 순서로 준다. 무엇을 몇 장 낼지는 화면이 고른다
     */
    List<Card> cards(long userId, LocalDate since, ReviewScope scope) {
        return jdbc.sql(CORE_SELECT + """
                               , u.title as unit,
                               (select max(r.service_date) from review_check r
                                 where r.user_id = p.user_id and r.core_question_id = c.id
                                   and not r.passed and r.service_date >= ?) as missed_on,
                               p.learned_on,
                               exists (select 1 from card_mark m
                                        where m.user_id = p.user_id and m.core_question_id = c.id) as marked
                        from core_question_progress p
                        join core_question c on c.id = p.core_question_id
                        join lesson l on l.id = c.lesson_id
                        join unit u on u.id = l.unit_id
                        where p.user_id = ? and c.active and c.points is not null
                        """ + scope.filter("c.id") + """

                        order by u.sort_order, l.sort_order, l.id, c.sort_order
                        """)
                .params(since, userId)
                .query((rs, n) -> new Card(toCore(rs), rs.getString("unit"),
                        rs.getObject("missed_on", LocalDate.class), rs.getObject("learned_on", LocalDate.class),
                        rs.getBoolean("marked")))
                .list();
    }

    /**
     * 다시 볼 카드로 표시한다. 배운 질문만 표시할 수 있고, 배우지 않은 질문이면 false다.
     * 이미 표시한 질문이면 그대로 둔다 (처음 표시한 때를 남긴다). 복습 일정은 건드리지 않는다
     */
    boolean markCard(long userId, long coreQuestionId, Instant now) {
        if (!learned(userId, coreQuestionId)) {
            return false;
        }
        jdbc.sql("""
                        insert into card_mark (user_id, core_question_id, marked_at) values (?, ?, ?)
                        on conflict (user_id, core_question_id) do nothing
                        """)
                .params(userId, coreQuestionId, Timestamp.from(now))
                .update();
        return true;
    }

    /** 표시를 끈다. 표시한 적이 없어도 된다 */
    void unmarkCard(long userId, long coreQuestionId) {
        jdbc.sql("delete from card_mark where user_id = ? and core_question_id = ?")
                .params(userId, coreQuestionId)
                .update();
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
                   c.external_key, c.sort_order, c.text, c.answer, c.points, c.blanks
            """;

    private Core toCore(java.sql.ResultSet rs) throws java.sql.SQLException {
        String lessonKey = rs.getString("lesson_key");
        String key = rs.getString("external_key");
        String points = rs.getString("points");
        String blanks = rs.getString("blanks");
        try {
            return new Core(rs.getLong("id"), rs.getLong("lesson_id"),
                    lessonKey.substring(lessonKey.indexOf('/') + 1), rs.getString("lesson_title"),
                    key.substring(key.lastIndexOf('/') + 1), rs.getInt("sort_order"), rs.getString("text"),
                    rs.getString("answer"), points == null ? null : json.readValue(points, STRING_LIST),
                    blanks == null ? null : json.readValue(blanks, STRING_LIST));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("포인트나 빈칸 문장의 JSON을 읽을 수 없다: " + points + " / " + blanks, e);
        }
    }
}

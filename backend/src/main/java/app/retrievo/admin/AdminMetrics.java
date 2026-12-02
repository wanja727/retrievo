package app.retrievo.admin;

import app.retrievo.common.ServiceDates;
import app.retrievo.grading.GradingPrices;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 운영 지표. 읽기만 한다.
 * <ul>
 *   <li>날짜는 서비스 날짜(KST 04시 경계, {@link ServiceDates})다. "최근 7일"은 오늘을 포함한 7일, "이번 주"는 월요일부터다
 *   <li>"답을 낸 날"은 문제를 풀었거나(answer_submission) 핵심 질문에 직접 답한(explanation_answer) 날이다. 연속 학습과 같은 기준이다
 *   <li>사용자의 학습 지표에서는 관리자 계정을 뺀다. 운영자가 직접 써 본 기록이 실사용자 수를 부풀리지 않게 한다.
 *       AI 채점(비용, 채점하지 못한 답)과 채점 정정은 실제로 든 비용과 콘텐츠의 문제라서 모두 센다
 * </ul>
 */
@Service
class AdminMetrics {

    /** 재방문율 표에 보여 줄 주(cohort) 수. 이번 주를 포함한다 */
    static final int COHORT_WEEKS = 8;
    /** 최근 채점 정정 목록의 길이 */
    static final int RECENT_OVERRIDES = 20;
    /** 날짜별 추세를 보여 줄 날 수. 오늘을 포함한다 */
    static final int DAILY_DAYS = 30;

    private final JdbcClient jdbc;
    private final Clock clock;

    AdminMetrics(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * today: 오늘(서비스 날짜). weekStart: 이번 주 월요일. recentFrom: "최근 7일"의 첫날.
     * excludedAdmins: 학습 지표에서 뺀 관리자 계정 수
     */
    record Metrics(Instant generatedAt, LocalDate today, LocalDate weekStart, LocalDate recentFrom,
            int excludedAdmins, Users users, List<Day> daily, Retention retention, Learning learning,
            Grading grading, Overrides overrides) {
    }

    /**
     * 서비스 날짜 하루의 숫자. active: 답을 낸 사용자. joined: 가입한 사용자 (둘 다 관리자는 뺀다).
     * graded: AI 채점한 답. costWon: 그 어림 비용(원). 단가를 모르는 모델은 더하지 않는다 (둘 다 모든 사용자)
     */
    record Day(LocalDate date, long active, long joined, long graded, double costWon) {
    }

    /** total: 전체. recent: 최근 7일 */
    record Count(long total, long recent) {
    }

    /** total: 가입자. joinedRecent: 최근 7일 가입. today: 오늘 답을 낸 사용자(DAU). thisWeek: 이번 주 답을 낸 사용자(WAU) */
    record Users(long total, long joinedRecent, long today, long thisWeek) {
    }

    /** eligible: 잴 수 있는 사람(확인할 날이 지났다). returned: 그 가운데 다시 답을 낸 사람 */
    record Rate(long returned, long eligible) {
    }

    /** weekStart: 처음 배운 날이 이 주(월요일부터)인 사람들. learners: 그 사람 수 */
    record Cohort(LocalDate weekStart, long learners, Rate day1, Rate day7) {
    }

    /** day1, day7: 모든 cohort를 합친 값 */
    record Retention(Rate day1, Rate day7, List<Cohort> cohorts) {
    }

    /** lessons: 끝낸 레슨(사용자×레슨). reviews: 복습 확인. reviewsPassed: 그 가운데 통과. graduated: 졸업한 핵심 질문(사용자×질문) */
    record Learning(Count lessons, Count reviews, Count reviewsPassed, Count graduated) {
    }

    /** costWon: 어림 비용(원). 단가를 모르는 모델이면 null */
    record ModelUsage(String model, long answers, long inputTokens, long outputTokens, Double costWon) {
    }

    /**
     * answers: AI 채점한 답. today: 오늘 채점한 답. costWon, costWonRecent: 단가를 아는 모델만 더한 어림 비용(원).
     * failed: 모델을 부를 수 없어 채점하지 못한 답. limited: 하루 채점 한도를 넘어 막은 답 (grading_incident)
     */
    record Grading(Count answers, long today, long inputTokens, long outputTokens, double costWon,
            double costWonRecent, List<ModelUsage> models, Count failed, Count limited) {
    }

    /** 채점 정정 한 건. 학습자의 닉네임과 답은 담지 않는다 (따로 열어 본다) */
    record OverrideRow(long id, Instant createdAt, String questionKey, String questionText, int pointIndex,
            String pointText, String graderComment) {
    }

    record Overrides(Count count, List<OverrideRow> recent) {
    }

    /** 가려 둔 학습자의 닉네임과 답. 관리자가 정정 한 건을 열어 볼 때만 준다 */
    record OverrideDetail(long id, String nickname, String answerText) {
    }

    @Transactional(readOnly = true)
    Metrics metrics(List<Long> adminIds) {
        Instant now = clock.instant();
        LocalDate today = ServiceDates.of(now);
        LocalDate weekStart = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate recentFrom = today.minusDays(6);
        Window w = new Window(today, weekStart, recentFrom,
                Timestamp.from(ServiceDates.startOf(recentFrom)), adminArray(adminIds));
        return new Metrics(now, today, weekStart, recentFrom, adminIds.size(), users(w), daily(w), retention(w),
                learning(w), grading(w), overrides(w));
    }

    @Transactional(readOnly = true)
    Optional<OverrideDetail> overrideDetail(long id) {
        return jdbc.sql("""
                        select po.id, u.nickname, po.answer_text
                        from point_override po join users u on u.id = po.user_id
                        where po.id = ?
                        """)
                .param(id)
                .query((rs, n) -> new OverrideDetail(rs.getLong("id"), rs.getString("nickname"),
                        rs.getString("answer_text")))
                .optional();
    }

    /** 이번 요청의 날짜 경계. recentStart: 최근 7일의 첫날이 시작하는 시각. admins: 뺄 사용자 id (Postgres 배열 글) */
    private record Window(LocalDate today, LocalDate weekStart, LocalDate recentFrom, Timestamp recentStart,
            String admins) {
    }

    /** 관리자 id는 숫자로 읽은 값이라 그대로 배열 글로 만든다. cast(:admins as bigint[])로 받는다 */
    private static String adminArray(List<Long> adminIds) {
        return adminIds.stream().map(String::valueOf).collect(Collectors.joining(",", "{", "}"));
    }

    private Users users(Window w) {
        record Joined(long total, long recent) {
        }
        Joined joined = jdbc.sql("""
                        select count(*) as total, count(*) filter (where created_at >= :recentStart) as recent
                        from users
                        where id <> all (cast(:admins as bigint[]))
                        """)
                .param("recentStart", w.recentStart())
                .param("admins", w.admins())
                .query((rs, n) -> new Joined(rs.getLong("total"), rs.getLong("recent")))
                .single();
        record Active(long today, long thisWeek) {
        }
        Active active = jdbc.sql("""
                        with active as (
                            select user_id, service_date from answer_submission where service_date >= :weekStart
                            union
                            select user_id, service_date from explanation_answer where service_date >= :weekStart
                        )
                        select count(distinct user_id) filter (where service_date = :today) as today,
                               count(distinct user_id) as this_week
                        from active
                        where user_id <> all (cast(:admins as bigint[]))
                        """)
                .param("weekStart", w.weekStart())
                .param("today", w.today())
                .param("admins", w.admins())
                .query((rs, n) -> new Active(rs.getLong("today"), rs.getLong("this_week")))
                .single();
        return new Users(joined.total(), joined.recent(), active.today(), active.thisWeek());
    }

    /** 최근 DAILY_DAYS일을 오래된 날부터 하루씩. 기록이 없는 날은 0이다 */
    private List<Day> daily(Window w) {
        LocalDate from = w.today().minusDays(DAILY_DAYS - 1);
        Map<LocalDate, Long> active = new HashMap<>();
        jdbc.sql("""
                        with active as (
                            select user_id, service_date from answer_submission where service_date >= :from
                            union
                            select user_id, service_date from explanation_answer where service_date >= :from
                        )
                        select service_date, count(distinct user_id) as users
                        from active
                        where user_id <> all (cast(:admins as bigint[]))
                        group by service_date
                        """)
                .param("from", from)
                .param("admins", w.admins())
                .query((rs, n) -> active.put(rs.getObject("service_date", LocalDate.class), rs.getLong("users")))
                .list();
        // 가입한 날은 가입 시각을 서비스 날짜로 바꿔서 센다
        Map<LocalDate, Long> joined = new HashMap<>();
        jdbc.sql("""
                        select created_at from users
                        where created_at >= :start and id <> all (cast(:admins as bigint[]))
                        """)
                .param("start", Timestamp.from(ServiceDates.startOf(from)))
                .param("admins", w.admins())
                .query((rs, n) -> joined.merge(ServiceDates.of(rs.getTimestamp("created_at").toInstant()), 1L,
                        Long::sum))
                .list();
        Map<LocalDate, Long> graded = new HashMap<>();
        Map<LocalDate, Double> cost = new HashMap<>();
        jdbc.sql("""
                        select service_date, model, count(*) as answers,
                               coalesce(sum(input_tokens), 0) as input_tokens,
                               coalesce(sum(output_tokens), 0) as output_tokens
                        from explanation_answer
                        where method = 'AI' and service_date >= :from
                        group by service_date, model
                        """)
                .param("from", from)
                .query((rs, n) -> {
                    LocalDate date = rs.getObject("service_date", LocalDate.class);
                    graded.merge(date, rs.getLong("answers"), Long::sum);
                    cost.merge(date, GradingPrices.won(rs.getString("model"), rs.getLong("input_tokens"),
                            rs.getLong("output_tokens")).orElse(0.0), Double::sum);
                    return date;
                })
                .list();
        List<Day> days = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(w.today()); date = date.plusDays(1)) {
            days.add(new Day(date, active.getOrDefault(date, 0L), joined.getOrDefault(date, 0L),
                    graded.getOrDefault(date, 0L), cost.getOrDefault(date, 0.0)));
        }
        return days;
    }

    /** 사용자 한 명의 처음 배운 날과, 다음 날과 7일 뒤(6~8일 뒤)에 답을 냈는지 */
    record Learner(LocalDate firstLearned, boolean day1, boolean day7) {
    }

    /**
     * 재방문율. 처음 배운 날은 레슨에서 처음으로 복습 일정이 생긴 날이다 (핵심 질문이나 개념을 처음 배운 날 가운데 이른 날).
     * 1일: 그다음 날 답을 냈는지. 7일: 6~8일 뒤 가운데 하루라도 답을 냈는지 (하루 여유).
     * 확인할 날이 아직 끝나지 않은 사람은 분모에서 뺀다
     */
    private Retention retention(Window w) {
        List<Learner> learners = jdbc.sql("""
                        with first_learned as (
                            select user_id, min(learned_on) as day
                            from (select user_id, learned_on from concept_progress where learned_on is not null
                                  union all
                                  select user_id, learned_on from core_question_progress) l
                            where user_id <> all (cast(:admins as bigint[]))
                            group by user_id
                        ), active as (
                            select user_id, service_date from answer_submission
                            union
                            select user_id, service_date from explanation_answer
                        )
                        select f.day,
                               exists (select 1 from active a
                                       where a.user_id = f.user_id and a.service_date = f.day + 1) as day1,
                               exists (select 1 from active a
                                       where a.user_id = f.user_id
                                         and a.service_date between f.day + 6 and f.day + 8) as day7
                        from first_learned f
                        """)
                .param("admins", w.admins())
                .query((rs, n) -> new Learner(rs.getObject("day", LocalDate.class), rs.getBoolean("day1"),
                        rs.getBoolean("day7")))
                .list();
        return retention(learners, w.today(), w.weekStart());
    }

    /** 처음 배운 날이 같은 주인 사람끼리 묶는다. 이번 주부터 거슬러 COHORT_WEEKS주를 보여 주고, 합계는 모든 사람으로 낸다 */
    static Retention retention(List<Learner> learners, LocalDate today, LocalDate thisWeek) {
        Map<LocalDate, List<Learner>> byWeek = new LinkedHashMap<>();
        for (int i = 0; i < COHORT_WEEKS; i++) {
            byWeek.put(thisWeek.minusWeeks(i), new ArrayList<>());
        }
        for (Learner l : learners) {
            List<Learner> week = byWeek.get(l.firstLearned().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)));
            if (week != null) {
                week.add(l);
            }
        }
        List<Cohort> cohorts = byWeek.entrySet().stream()
                .map(e -> new Cohort(e.getKey(), e.getValue().size(), day1(e.getValue(), today),
                        day7(e.getValue(), today)))
                .toList();
        return new Retention(day1(learners, today), day7(learners, today), cohorts);
    }

    /** 다음 날이 끝났어야 잰다 */
    private static Rate day1(List<Learner> learners, LocalDate today) {
        List<Learner> eligible = learners.stream().filter(l -> l.firstLearned().plusDays(1).isBefore(today)).toList();
        return new Rate(eligible.stream().filter(Learner::day1).count(), eligible.size());
    }

    /** 8일 뒤(여유의 마지막 날)가 끝났어야 잰다 */
    private static Rate day7(List<Learner> learners, LocalDate today) {
        List<Learner> eligible = learners.stream().filter(l -> l.firstLearned().plusDays(8).isBefore(today)).toList();
        return new Rate(eligible.stream().filter(Learner::day7).count(), eligible.size());
    }

    private Learning learning(Window w) {
        // 끝낸 레슨: 레슨의 개념을 모두 학습 완료(1단계 이상 도달)한 것. 끝낸 날은 마지막 개념을 배운 날
        Count lessons = count("""
                select count(*) as total, count(*) filter (where done_on >= :recentFrom) as recent
                from (select p.user_id, c.lesson_id, max(p.learned_on) as done_on
                      from concept_progress p join concept c on c.id = p.concept_id
                      where p.best_stage >= 1 and p.user_id <> all (cast(:admins as bigint[]))
                      group by p.user_id, c.lesson_id
                      having count(*) = (select count(*) from concept c2 where c2.lesson_id = c.lesson_id)) done
                """, w);
        Count reviews = count("""
                select count(*) as total, count(*) filter (where service_date >= :recentFrom) as recent
                from review_check where user_id <> all (cast(:admins as bigint[]))
                """, w);
        Count passed = count("""
                select count(*) as total, count(*) filter (where service_date >= :recentFrom) as recent
                from review_check where passed and user_id <> all (cast(:admins as bigint[]))
                """, w);
        Count graduated = count("""
                select count(*) as total, count(*) filter (where graduated_at >= :recentStart) as recent
                from core_question_progress
                where graduated_at is not null and user_id <> all (cast(:admins as bigint[]))
                """, w);
        return new Learning(lessons, reviews, passed, graduated);
    }

    private Grading grading(Window w) {
        record Row(String model, long answers, long recent, long today, long in, long out, long inRecent,
                long outRecent) {
        }
        List<Row> rows = jdbc.sql("""
                        select model,
                               count(*) as answers,
                               count(*) filter (where service_date >= :recentFrom) as recent,
                               count(*) filter (where service_date = :today) as today,
                               coalesce(sum(input_tokens), 0) as input_tokens,
                               coalesce(sum(output_tokens), 0) as output_tokens,
                               coalesce(sum(input_tokens) filter (where service_date >= :recentFrom), 0) as input_recent,
                               coalesce(sum(output_tokens) filter (where service_date >= :recentFrom), 0) as output_recent
                        from explanation_answer
                        where method = 'AI'
                        group by model
                        order by count(*) desc, model
                        """)
                .param("recentFrom", w.recentFrom())
                .param("today", w.today())
                .query((rs, n) -> new Row(rs.getString("model"), rs.getLong("answers"), rs.getLong("recent"),
                        rs.getLong("today"), rs.getLong("input_tokens"), rs.getLong("output_tokens"),
                        rs.getLong("input_recent"), rs.getLong("output_recent")))
                .list();
        List<ModelUsage> models = rows.stream()
                .map(r -> new ModelUsage(r.model(), r.answers(), r.in(), r.out(),
                        GradingPrices.won(r.model(), r.in(), r.out()).orElse(null)))
                .toList();
        double cost = rows.stream().mapToDouble(r -> GradingPrices.won(r.model(), r.in(), r.out()).orElse(0.0)).sum();
        double costRecent = rows.stream()
                .mapToDouble(r -> GradingPrices.won(r.model(), r.inRecent(), r.outRecent()).orElse(0.0)).sum();
        return new Grading(
                new Count(rows.stream().mapToLong(Row::answers).sum(), rows.stream().mapToLong(Row::recent).sum()),
                rows.stream().mapToLong(Row::today).sum(),
                rows.stream().mapToLong(Row::in).sum(), rows.stream().mapToLong(Row::out).sum(),
                cost, costRecent, models, incidents("FAILED", w), incidents("LIMITED", w));
    }

    /** 채점하지 못한 답. 학습자가 실제로 겪은 것이라 관리자 계정도 센다 */
    private Count incidents(String kind, Window w) {
        return jdbc.sql("""
                        select count(*) as total, count(*) filter (where service_date >= :recentFrom) as recent
                        from grading_incident where kind = :kind
                        """)
                .param("recentFrom", w.recentFrom())
                .param("kind", kind)
                .query((rs, n) -> new Count(rs.getLong("total"), rs.getLong("recent")))
                .single();
    }

    private Overrides overrides(Window w) {
        Count count = count("""
                select count(*) as total, count(*) filter (where created_at >= :recentStart) as recent
                from point_override
                """, w);
        List<OverrideRow> recent = jdbc.sql("""
                        select po.id, po.created_at, po.question_key, cq.text as question_text, po.point_index,
                               po.point_text, po.grader_comment
                        from point_override po join core_question cq on cq.id = po.core_question_id
                        order by po.created_at desc, po.id desc
                        limit :limit
                        """)
                .param("limit", RECENT_OVERRIDES)
                .query((rs, n) -> new OverrideRow(rs.getLong("id"), rs.getTimestamp("created_at").toInstant(),
                        rs.getString("question_key"), rs.getString("question_text"), rs.getInt("point_index"),
                        rs.getString("point_text"), rs.getString("grader_comment")))
                .list();
        return new Overrides(count, recent);
    }

    /** total과 recent 두 칸을 내는 쿼리. 쓰는 이름 있는 값만 넣는다 */
    private Count count(String sql, Window w) {
        var spec = jdbc.sql(sql);
        if (sql.contains(":recentFrom")) {
            spec = spec.param("recentFrom", w.recentFrom());
        }
        if (sql.contains(":recentStart")) {
            spec = spec.param("recentStart", w.recentStart());
        }
        if (sql.contains(":admins")) {
            spec = spec.param("admins", w.admins());
        }
        return spec.query((rs, n) -> new Count(rs.getLong("total"), rs.getLong("recent"))).single();
    }
}

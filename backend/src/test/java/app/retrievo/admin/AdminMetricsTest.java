package app.retrievo.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.auth.RetrievoUser;
import app.retrievo.common.ServiceDates;
import app.retrievo.content.ContentImporter;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * 운영 지표 화면의 API. 관리자(사용자 id 1)만 열 수 있고, 그 밖에는 없는 주소와 같은 404다.
 * 지표는 오늘을 2026-12-02(수, KST 10시)로 두고 날짜를 정해 넣은 기록에서 센다.
 * 이번 주는 11-30(월)부터, 최근 7일은 11-26부터다
 */
@TestPropertySource(properties = "retrievo.admin.user-ids=1")
class AdminMetricsTest extends IntegrationTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 2);
    private static final List<String> ENDPOINTS =
            List.of("/api/admin/access", "/api/admin/metrics", "/api/admin/point-overrides/1");

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    long admin;
    long a;
    long b;
    long c;
    long d;

    @BeforeEach
    void setUp() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
        admin = createUser("운영자");
        a = createUser("가나");
        b = createUser("다라");
        c = createUser("마바");
        d = createUser("사아");
        assertThat(admin).isEqualTo(1);
    }

    // ---- 접근 ----

    @Test
    void 로그인하지_않았으면_모두_없는_주소와_같은_404() throws Exception {
        JsonNode unknown = notFoundBody(get("/api/admin/nothing-here"), "/api/admin/nothing-here");
        for (String url : ENDPOINTS) {
            assertThat(notFoundBody(get(url), url)).as(url).isEqualTo(unknown);
        }
    }

    @Test
    void 관리자가_아닌_사용자는_로그인해도_404() throws Exception {
        JsonNode unknown = notFoundBody(get("/api/admin/nothing-here"), "/api/admin/nothing-here");
        for (String url : ENDPOINTS) {
            assertThat(notFoundBody(get(url).with(oauth2Login().oauth2User(new RetrievoUser(a))), url))
                    .as(url).isEqualTo(unknown);
            assertThat(notFoundBody(get(url).header("X-Dev-User-Id", a), url)).as(url).isEqualTo(unknown);
        }
    }

    @Test
    void 관리자는_카카오_로그인_세션으로_연다() throws Exception {
        mvc.perform(get("/api/admin/access").with(oauth2Login().oauth2User(new RetrievoUser(admin))))
                .andExpect(status().isNoContent());
        MvcResult result = mvc.perform(get("/api/admin/metrics").with(oauth2Login().oauth2User(new RetrievoUser(admin))))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(result.getResponse().getHeader("Cache-Control")).contains("no-store");
    }

    @Test
    void 다른_메서드로_보내도_관리자가_아니면_없는_주소와_같다() throws Exception {
        for (String url : ENDPOINTS) {
            MvcResult unknown = mvc.perform(post("/api/admin/nothing-here").with(csrf())).andReturn();
            MvcResult admin = mvc.perform(post(url).with(csrf())).andReturn();
            assertThat(admin.getResponse().getStatus()).as(url).isEqualTo(unknown.getResponse().getStatus());
            assertThat(admin.getResponse().getContentAsString().replace(url.substring(1), "<url>")).as(url)
                    .isEqualTo(unknown.getResponse().getContentAsString().replace("api/admin/nothing-here", "<url>"));
        }
    }

    @Test
    void 쓰기_요청은_받지_않는다() throws Exception {
        mvc.perform(post("/api/admin/metrics").with(oauth2Login().oauth2User(new RetrievoUser(admin))).with(csrf()))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    void 관리자_id에_숫자가_아닌_값이_있으면_서버를_띄우지_않는다() {
        assertThat(AdminAccess.parse("")).isEmpty();
        assertThat(AdminAccess.parse(" 3, 12 ,3 ")).containsExactly(3L, 12L);
        assertThatThrownBy(() -> AdminAccess.parse("3,kakao")).isInstanceOf(IllegalStateException.class);
    }

    // ---- 지표 ----

    @Test
    void 가입자와_답을_낸_사용자는_서비스_날짜로_세고_관리자는_뺀다() throws Exception {
        givenHistory();
        JsonNode m = metrics();

        assertThat(m.get("today").asText()).isEqualTo("2026-12-02");
        assertThat(m.get("weekStart").asText()).isEqualTo("2026-11-30");
        assertThat(m.get("recentFrom").asText()).isEqualTo("2026-11-26");
        assertThat(m.get("excludedAdmins").asInt()).isEqualTo(1);
        // 가나, 다라, 마바, 사아. 최근 7일 가입은 11-26 04:00 KST부터라 03:59에 가입한 다라는 빠진다
        assertThat(m.at("/users/total").asLong()).isEqualTo(4);
        assertThat(m.at("/users/joinedRecent").asLong()).isEqualTo(2);
        // 오늘: 마바, 사아 (운영자는 뺀다). 이번 주: 다라(12-01)까지
        assertThat(m.at("/users/today").asLong()).isEqualTo(2);
        assertThat(m.at("/users/thisWeek").asLong()).isEqualTo(3);
    }

    @Test
    void 날짜별_숫자는_최근_30일을_오래된_날부터_하루씩_준다() throws Exception {
        givenHistory();
        JsonNode daily = metrics().get("daily");

        assertThat(daily).hasSize(30);
        assertThat(daily.get(0).get("date").asText()).isEqualTo("2026-11-03");
        assertThat(daily.get(29).get("date").asText()).isEqualTo("2026-12-02");
        // 오늘은 마바와 사아가 답했다. 운영자의 답은 사람 수에서 빼고, 채점 수와 비용에는 넣는다
        assertThat(day(daily, "2026-12-02")).containsExactly(2L, 0L, 3L);
        assertThat(day(daily, "2026-12-02", "costWon")).isCloseTo(0.84, org.assertj.core.data.Offset.offset(0.001));
        assertThat(day(daily, "2026-12-01")).containsExactly(2L, 1L, 59L);
        // 운영자만 답한 날이 아니라 가나가 답한 날이다. 운영자는 빠져서 1명
        assertThat(day(daily, "2026-11-11")).containsExactly(1L, 0L, 0L);
        // 11-26 03:59에 가입한 다라는 서비스 날짜로 11-25, 04:00에 가입한 마바는 11-26
        assertThat(day(daily, "2026-11-25")).containsExactly(0L, 1L, 0L);
        assertThat(day(daily, "2026-11-26")).containsExactly(0L, 1L, 0L);
        // 기록이 없는 날은 0
        assertThat(day(daily, "2026-11-05")).containsExactly(0L, 0L, 0L);
        assertThat(day(daily, "2026-11-19", "costWon")).isCloseTo(210.0, org.assertj.core.data.Offset.offset(0.001));
    }

    /** 그날의 답한 사람, 가입, 채점 수 */
    private static List<Long> day(JsonNode daily, String date) {
        for (JsonNode d : daily) {
            if (d.get("date").asText().equals(date)) {
                return List.of(d.get("active").asLong(), d.get("joined").asLong(), d.get("graded").asLong());
            }
        }
        throw new AssertionError(date + "이 없다");
    }

    private static double day(JsonNode daily, String date, String field) {
        for (JsonNode d : daily) {
            if (d.get("date").asText().equals(date)) {
                return d.get(field).asDouble();
            }
        }
        throw new AssertionError(date + "이 없다");
    }

    @Test
    void 재방문율은_처음_배운_날의_다음_날과_6에서_8일_뒤로_잰다() throws Exception {
        givenHistory();
        JsonNode r = metrics().get("retention");

        // 1일: 가나(11-11 문제 풀이), 마바(11-30)는 돌아왔고 다라(11-21)는 안 왔다. 사아는 다음 날이 오늘이라 아직 못 잰다
        assertThat(rate(r.get("day1"))).containsExactly(2L, 3L);
        // 7일: 다라는 7일 뒤(11-27)에 왔고, 가나는 9일 뒤(11-19)에 와서 여유 밖이다. 마바와 사아는 아직 못 잰다
        assertThat(rate(r.get("day7"))).containsExactly(1L, 2L);

        JsonNode cohorts = r.get("cohorts");
        assertThat(cohorts).hasSize(AdminMetrics.COHORT_WEEKS);
        assertThat(cohort(cohorts, 0)).isEqualTo(Map.of("week", "2026-11-30", "learners", 1L,
                "day1", List.of(0L, 0L), "day7", List.of(0L, 0L)));
        assertThat(cohort(cohorts, 1)).isEqualTo(Map.of("week", "2026-11-23", "learners", 1L,
                "day1", List.of(1L, 1L), "day7", List.of(0L, 0L)));
        // 다라의 처음 배운 날은 핵심 질문을 배운 11-20이다 (개념은 11-21)
        assertThat(cohort(cohorts, 2)).isEqualTo(Map.of("week", "2026-11-16", "learners", 1L,
                "day1", List.of(0L, 1L), "day7", List.of(1L, 1L)));
        assertThat(cohort(cohorts, 3)).isEqualTo(Map.of("week", "2026-11-09", "learners", 1L,
                "day1", List.of(1L, 1L), "day7", List.of(0L, 1L)));
        assertThat(cohort(cohorts, 4).get("learners")).isEqualTo(0L);
    }

    @Test
    void 레슨_완료와_복습과_졸업을_센다() throws Exception {
        givenHistory();
        JsonNode l = metrics().get("learning");

        // 가나(11-10), 다라(11-21), 마바(11-29). 사아는 아직 배우는 중, 운영자는 뺀다
        assertThat(count(l.get("lessons"))).containsExactly(3L, 1L);
        assertThat(count(l.get("reviews"))).containsExactly(4L, 2L);
        assertThat(count(l.get("reviewsPassed"))).containsExactly(3L, 2L);
        assertThat(count(l.get("graduated"))).containsExactly(2L, 1L);
    }

    @Test
    void AI_채점은_모든_사용자의_토큰으로_비용을_어림한다() throws Exception {
        givenHistory();
        JsonNode g = metrics().get("grading");

        // 마바와 사아의 오늘 답, 가나의 11-19 답, 운영자의 오늘 답, 마바가 11-30에 쓴 60개, 사아가 12-01에 쓴 59개
        assertThat(count(g.get("answers"))).containsExactly(123L, 122L);
        assertThat(g.get("today").asLong()).isEqualTo(3);
        assertThat(g.get("inputTokens").asLong()).isEqualTo(1_003_500);
        assertThat(g.get("outputTokens").asLong()).isEqualTo(100_650);
        // Haiku 입력 1,003,000 x $0.10/M + 출력 100,600 x $0.50/M = $0.1506 = 210.84원. 단가를 모르는 모델은 더하지 않는다
        assertThat(g.get("costWon").asDouble()).isCloseTo(210.84, org.assertj.core.data.Offset.offset(0.001));
        assertThat(g.get("costWonRecent").asDouble()).isCloseTo(0.84, org.assertj.core.data.Offset.offset(0.001));
        assertThat(g.get("models")).hasSize(2);
        assertThat(g.at("/models/0/model").asText()).isEqualTo("claude-haiku-5-5");
        assertThat(g.at("/models/0/answers").asLong()).isEqualTo(122);
        assertThat(g.at("/models/1/model").asText()).isEqualTo("claude-old-model");
        assertThat(g.at("/models/1/costWon").isNull()).isTrue();
    }

    @Test
    void 채점하지_못한_답과_한도를_넘어_막은_답을_남기고_센다() throws Exception {
        jdbc.update("""
                insert into core_question_progress (user_id, core_question_id, stage, best_stage, learned_on, due_date, updated_at)
                values (?, ?, 1, 1, ?, ?, now())
                """, a, coreQuestion("q1"), TODAY.minusDays(1), TODAY);
        // 최근 7일보다 전의 실패 하나
        jdbc.update("""
                insert into grading_incident (user_id, core_question_id, kind, service_date, created_at)
                values (?, ?, 'FAILED', ?, now())
                """, admin, coreQuestion("q1"), LocalDate.of(2026, 11, 20));
        clock.set(ServiceDates.startOf(TODAY).plus(Duration.ofHours(6)));

        grader.fail();
        explainAs(a, "포인트1 비밀스러운 답").andExpect(status().isServiceUnavailable());
        grader.reset();
        aiAnswers(a, TODAY, 60);
        explainAs(a, "포인트1").andExpect(status().isTooManyRequests());

        assertThat(jdbc.queryForList("""
                select kind, detail, service_date from grading_incident where user_id = ? order by id
                """, a)).satisfiesExactly(
                failed -> assertThat(failed).containsEntry("kind", "FAILED")
                        .containsEntry("detail", "테스트: 채점 모델을 부를 수 없다")
                        .containsEntry("service_date", java.sql.Date.valueOf(TODAY)),
                limited -> assertThat(limited).containsEntry("kind", "LIMITED").containsEntry("detail", null));
        // 학습자의 답은 남기지 않는다
        assertThat(jdbc.queryForObject("select count(*) from grading_incident where detail like '%비밀스러운%'",
                Integer.class)).isZero();

        JsonNode g = metrics().get("grading");
        assertThat(count(g.get("failed"))).containsExactly(2L, 1L);
        assertThat(count(g.get("limited"))).containsExactly(1L, 1L);
    }

    private org.springframework.test.web.servlet.ResultActions explainAs(long userId, String answer) throws Exception {
        return mvc.perform(post("/api/me/reviews/explanations").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("clientSubmissionId", UUID.randomUUID(),
                        "coreQuestionId", coreQuestion("q1"), "answer", answer))));
    }

    @Test
    void 채점_정정은_질문과_포인트만_보이고_닉네임과_답은_열어_볼_때만_준다() throws Exception {
        givenHistory();
        MvcResult result = mvc.perform(get("/api/admin/metrics").header("X-Dev-User-Id", admin))
                .andExpect(status().isOk()).andReturn();
        String raw = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode o = json.readTree(raw).get("overrides");

        assertThat(count(o.get("count"))).containsExactly(2L, 1L);
        JsonNode latest = o.get("recent").get(0);
        assertThat(latest.get("questionKey").asText()).isEqualTo("dev/review/q1");
        assertThat(latest.get("questionText").asText()).isEqualTo("첫째 질문은 무엇인가요?");
        assertThat(latest.get("pointIndex").asInt()).isEqualTo(1);
        assertThat(latest.get("pointText").asText()).isEqualTo("첫째 질문의 둘째 포인트예요");
        assertThat(latest.get("graderComment").asText()).isEqualTo("빠졌어요");
        assertThat(latest.has("nickname")).isFalse();
        assertThat(latest.has("answerText")).isFalse();
        assertThat(raw).doesNotContain("마바의 답", "마바").doesNotContain("가나의 답");

        JsonNode detail = json.readTree(mvc.perform(get("/api/admin/point-overrides/" + latest.get("id").asLong())
                        .header("X-Dev-User-Id", admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(detail.get("nickname").asText()).isEqualTo("마바");
        assertThat(detail.get("answerText").asText()).isEqualTo("마바의 답");
    }

    // ---- 기록 만들기 ----

    /**
     * 사용자마다의 기록. 날짜는 서비스 날짜다.
     * <ul>
     *   <li>운영자: 11-10 배움, 11-11과 오늘 답함, 11-30 졸업, 오늘 단가를 모르는 모델로 채점
     *   <li>가나: 11-10 가입하고 개념을 배움(11-10). 11-11 문제를 풀고, 11-19 AI로 답함(토큰이 많다). 질문 하나 11-20 졸업
     *   <li>다라: 11-26 03:59 KST 가입(서비스 날짜 11-25). 핵심 질문 11-20 배움, 개념 11-21. 11-27 복습(통과)과 12-01에 답함.
     *       질문 하나 11-28 졸업
     *   <li>마바: 11-26 04:00 KST 가입. 11-29 배움. 11-30에 한도(60)까지 채점, 11-30 복습(통과), 오늘 AI로 답함
     *   <li>사아: 12-01 가입. 12-01 핵심 질문을 배움(개념은 아직 배우는 중). 12-01에 59개 채점, 오늘 AI로 답함
     * </ul>
     */
    private void givenHistory() {
        clock.set(kst(TODAY, 10, 0).toInstant());
        joined(admin, kst(LocalDate.of(2026, 11, 1), 12, 0));
        joined(a, kst(LocalDate.of(2026, 11, 10), 12, 0));
        joined(b, kst(LocalDate.of(2026, 11, 26), 3, 59));
        joined(c, kst(LocalDate.of(2026, 11, 26), 4, 0));
        joined(d, kst(LocalDate.of(2026, 12, 1), 12, 0));

        conceptLearned(admin, LocalDate.of(2026, 11, 10), 1);
        conceptLearned(a, LocalDate.of(2026, 11, 10), 1);
        conceptLearned(b, LocalDate.of(2026, 11, 21), 2);
        conceptLearned(c, LocalDate.of(2026, 11, 29), 1);
        conceptLearning(d);

        graduated(admin, "q1", LocalDate.of(2026, 11, 10), kst(LocalDate.of(2026, 11, 30), 10, 0));
        graduated(a, "q1", LocalDate.of(2026, 11, 10), kst(LocalDate.of(2026, 11, 20), 10, 0));
        graduated(b, "q1", LocalDate.of(2026, 11, 20), kst(LocalDate.of(2026, 11, 28), 10, 0));
        questionLearned(b, "q2", LocalDate.of(2026, 11, 20));
        questionLearned(d, "q1", LocalDate.of(2026, 12, 1));

        // 답을 낸 날
        selfAnswer(admin, LocalDate.of(2026, 11, 11));
        reviewCheck(admin, selfAnswer(admin, LocalDate.of(2026, 11, 11)), true);
        aiAnswer(admin, TODAY, "claude-old-model", 500, 50);

        selfAnswer(a, LocalDate.of(2026, 11, 10));
        problemAnswer(a, LocalDate.of(2026, 11, 11));
        reviewCheck(a, selfAnswer(a, LocalDate.of(2026, 11, 11)), true);
        long aLate = aiAnswer(a, LocalDate.of(2026, 11, 19), "claude-haiku-5-5", 1_000_000, 100_000);
        reviewCheck(a, aLate, false);

        selfAnswer(b, LocalDate.of(2026, 11, 20));
        reviewCheck(b, selfAnswer(b, LocalDate.of(2026, 11, 27)), true);
        selfAnswer(b, LocalDate.of(2026, 12, 1));

        selfAnswer(c, LocalDate.of(2026, 11, 29));
        aiAnswers(c, LocalDate.of(2026, 11, 30), 60);
        reviewCheck(c, selfAnswer(c, LocalDate.of(2026, 11, 30)), true);
        long cToday = aiAnswer(c, TODAY, "claude-haiku-5-5", 1000, 200);

        selfAnswer(d, LocalDate.of(2026, 12, 1));
        aiAnswers(d, LocalDate.of(2026, 12, 1), 59);
        aiAnswer(d, TODAY, "claude-haiku-5-5", 2000, 400);

        pointOverride(a, aLate, "가나의 답", kst(LocalDate.of(2026, 11, 19), 11, 0));
        pointOverride(c, cToday, "마바의 답", kst(TODAY, 9, 0));
    }

    private static Timestamp kst(LocalDate date, int hour, int minute) {
        return Timestamp.from(LocalDateTime.of(date, java.time.LocalTime.of(hour, minute))
                .atZone(ServiceDates.ZONE).toInstant());
    }

    private static Timestamp at(LocalDate serviceDate) {
        return Timestamp.from(ServiceDates.startOf(serviceDate).plus(Duration.ofHours(8)));
    }

    private void joined(long userId, Timestamp at) {
        jdbc.update("update users set created_at = ? where id = ?", at, userId);
    }

    private long concept() {
        return jdbc.queryForObject("select id from concept", Long.class);
    }

    private long coreQuestion(String key) {
        return jdbc.queryForObject("select id from core_question where external_key = ?", Long.class,
                "dev/review/" + key);
    }

    private void conceptLearned(long userId, LocalDate learnedOn, int bestStage) {
        jdbc.update("""
                insert into concept_progress (user_id, concept_id, stage, best_stage, learned_on, due_date, updated_at)
                values (?, ?, 1, ?, ?, ?, now())
                """, userId, concept(), bestStage, learnedOn, learnedOn.plusDays(3));
    }

    private void conceptLearning(long userId) {
        jdbc.update("""
                insert into concept_progress (user_id, concept_id, stage, best_stage, updated_at)
                values (?, ?, 0, 0, now())
                """, userId, concept());
    }

    private void questionLearned(long userId, String key, LocalDate learnedOn) {
        jdbc.update("""
                insert into core_question_progress (user_id, core_question_id, stage, best_stage, learned_on, due_date, updated_at)
                values (?, ?, 1, 1, ?, ?, now())
                """, userId, coreQuestion(key), learnedOn, learnedOn.plusDays(1));
    }

    private void graduated(long userId, String key, LocalDate learnedOn, Timestamp graduatedAt) {
        jdbc.update("""
                insert into core_question_progress
                    (user_id, core_question_id, stage, best_stage, learned_on, graduated_at, updated_at)
                values (?, ?, 5, 5, ?, ?, now())
                """, userId, coreQuestion(key), learnedOn, graduatedAt);
    }

    private long selfAnswer(long userId, LocalDate date) {
        return jdbc.queryForObject("""
                insert into explanation_answer
                    (user_id, core_question_id, client_submission_id, method, point_results, passed, service_date, created_at)
                values (?, ?, gen_random_uuid(), 'SELF', '[]', true, ?, ?)
                returning id
                """, Long.class, userId, coreQuestion("q1"), date, at(date));
    }

    private long aiAnswer(long userId, LocalDate date, String model, int inputTokens, int outputTokens) {
        String text = userId == a ? "가나의 답" : userId == c ? "마바의 답" : "답";
        return jdbc.queryForObject("""
                insert into explanation_answer
                    (user_id, core_question_id, client_submission_id, method, answer_text, point_results, passed,
                     model, input_tokens, output_tokens, millis, service_date, created_at)
                values (?, ?, gen_random_uuid(), 'AI', ?, '[]', false, ?, ?, ?, 1000, ?, ?)
                returning id
                """, Long.class, userId, coreQuestion("q1"), text, model, inputTokens, outputTokens, date, at(date));
    }

    /** 토큰을 세지 않는 채점 답 count개 (한도 계산용) */
    private void aiAnswers(long userId, LocalDate date, int count) {
        jdbc.update("""
                insert into explanation_answer
                    (user_id, core_question_id, client_submission_id, method, answer_text, point_results, passed,
                     model, input_tokens, output_tokens, millis, service_date, created_at)
                select ?, ?, gen_random_uuid(), 'AI', '답', '[]', true, 'claude-haiku-5-5', 0, 0, 1000, ?, ?
                from generate_series(1, ?)
                """, userId, coreQuestion("q2"), date, at(date), count);
    }

    private void problemAnswer(long userId, LocalDate date) {
        long versionId = jdbc.queryForObject("select current_version_id from question where external_key = ?",
                Long.class, "dev/review/a1");
        jdbc.update("""
                insert into answer_submission
                    (user_id, question_version_id, client_submission_id, selected, correct, service_date, submitted_at)
                values (?, ?, gen_random_uuid(), '1', true, ?, ?)
                """, userId, versionId, date, at(date));
    }

    private void reviewCheck(long userId, long explanationAnswerId, boolean passed) {
        jdbc.update("""
                insert into review_check
                    (user_id, core_question_id, kind, passed, stage_before, stage_after, due_date,
                     explanation_answer_id, service_date, checked_at)
                select user_id, core_question_id, 'EXPLAIN', ?, 1, ?, service_date, id, service_date, created_at
                from explanation_answer where id = ? and user_id = ?
                """, passed, passed ? 2 : 1, explanationAnswerId, userId);
    }

    private void pointOverride(long userId, long answerId, String answerText, Timestamp at) {
        jdbc.update("""
                insert into point_override
                    (user_id, explanation_answer_id, core_question_id, question_key, point_index, point_text,
                     answer_text, grader_comment, created_at)
                values (?, ?, ?, 'dev/review/q1', 1, '첫째 질문의 둘째 포인트예요', ?, '빠졌어요', ?)
                """, userId, answerId, coreQuestion("q1"), answerText, at);
    }

    // ---- 응답 읽기 ----

    private JsonNode metrics() throws Exception {
        return json.readTree(mvc.perform(get("/api/admin/metrics").header("X-Dev-User-Id", admin))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    /** 404 본문에서 주소에 따라 달라지는 칸(instance, detail의 주소)을 지운 것 */
    private JsonNode notFoundBody(MockHttpServletRequestBuilder request, String url) throws Exception {
        MvcResult result = mvc.perform(request).andExpect(status().isNotFound()).andReturn();
        ObjectNode body = (ObjectNode) json.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
        body.put("instance", body.path("instance").asText().replace(url, "<url>"));
        body.put("detail", body.path("detail").asText().replace(url.substring(1), "<url>"));
        body.put("contentType", result.getResponse().getContentType());
        return body;
    }

    private static List<Long> rate(JsonNode rate) {
        return List.of(rate.get("returned").asLong(), rate.get("eligible").asLong());
    }

    private static List<Long> count(JsonNode count) {
        return List.of(count.get("total").asLong(), count.get("recent").asLong());
    }

    private static Map<String, Object> cohort(JsonNode cohorts, int i) {
        JsonNode c = cohorts.get(i);
        return Map.of("week", c.get("weekStart").asText(), "learners", c.get("learners").asLong(),
                "day1", rate(c.get("day1")), "day7", rate(c.get("day7")));
    }
}

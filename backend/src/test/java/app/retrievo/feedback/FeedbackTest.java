package app.retrievo.feedback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.content.ContentImporter;
import app.retrievo.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 학습자가 레슨 본문과 문제에 남기는 의견. 화면은 번호나 레슨 키만 보내고, 고칠 곳의 키와 그때의 글은 서버가 찾아 남긴다.
 * 운영자(사용자 id 1)는 의견을 꺼내 보고 상태를 바꾼다. 문제 파일은 content/review.yaml이다
 */
@TestPropertySource(properties = "retrievo.admin.user-ids=1")
class FeedbackTest extends IntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    long admin;
    long userId;

    @BeforeEach
    void setUp() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
        admin = createUser("admin");
        userId = createUser("tester");
        assertThat(admin).isEqualTo(1);
    }

    @Test
    void 문제에_남긴_의견은_문제_키와_그때의_글을_함께_남긴다() throws Exception {
        long versionId = jdbc.queryForObject(
                "select current_version_id from question where external_key = 'dev/review/a1'", Long.class);

        send(userId, Map.of("surface", "PROBLEM", "category", "WRONG", "message", "  정답이 2번 같아요  ",
                "questionVersionId", versionId, "context", Map.of("내 답", "틀린 답", "빈 값", " ")))
                .andExpect(status().isCreated());

        Map<String, Object> row = jdbc.queryForMap("select * from feedback");
        assertThat(row).containsEntry("user_id", userId).containsEntry("surface", "PROBLEM")
                .containsEntry("category", "WRONG").containsEntry("lesson_key", "dev/review")
                .containsEntry("section", "q1").containsEntry("question_key", "dev/review/a1")
                .containsEntry("core_question_key", "dev/review/q1").containsEntry("question_version_id", versionId)
                .containsEntry("target_text", "첫째 질문의 배운 날 문제").containsEntry("message", "정답이 2번 같아요")
                .containsEntry("status", "OPEN");
        assertThat(json.readTree(row.get("context").toString())).isEqualTo(json.readTree("{\"내 답\": \"틀린 답\"}"));
    }

    @Test
    void 핵심_질문에_남긴_의견은_질문_키를_남기고_갈래를_고르지_않으면_OTHER다() throws Exception {
        long coreId = jdbc.queryForObject(
                "select id from core_question where external_key = 'dev/review/q2'", Long.class);

        send(userId, Map.of("surface", "EXPLAIN", "message", "채점이 너무 까다로워요", "coreQuestionId", coreId))
                .andExpect(status().isCreated());

        assertThat(jdbc.queryForMap("select * from feedback"))
                .containsEntry("category", "OTHER").containsEntry("lesson_key", "dev/review")
                .containsEntry("section", "q2").containsEntry("question_key", null)
                .containsEntry("core_question_key", "dev/review/q2")
                .containsEntry("target_text", "둘째 질문은 무엇인가요?");
    }

    @Test
    void 레슨_본문에_남긴_의견은_레슨_키와_구역을_남긴다() throws Exception {
        send(userId, Map.of("surface", "LESSON", "category", "UNCLEAR", "message", "예시가 더 있으면 좋겠어요",
                "lessonKey", "review", "section", "q2")).andExpect(status().isCreated());
        // 앱에 아직 가져오지 않은 레슨의 본문에도 남길 수 있다. 레슨 키만 남는다
        send(userId, Map.of("surface", "LESSON_QUIZ", "message", "보기가 헷갈려요", "lessonKey", "not-imported",
                "section", "predict")).andExpect(status().isCreated());

        assertThat(jdbc.queryForList("select lesson_key, section, target_text from feedback order by id"))
                .containsExactly(
                        Map.of("lesson_key", "dev/review", "section", "q2", "target_text", "복습 시험용 레슨"),
                        Map.of("lesson_key", "not-imported", "section", "predict", "target_text", "not-imported"));
    }

    @Test
    void 레슨과_상관없는_의견은_갈래를_골라_보내고_가리키는_곳이_없다() throws Exception {
        send(userId, Map.of("surface", "APP", "category", "LESSON_REQUEST", "message", "Kafka 레슨이 있으면 좋겠어요",
                "lessonKey", "review", "section", "q1")).andExpect(status().isCreated());
        send(userId, Map.of("surface", "APP", "category", "SERVICE", "message", "알림이 편해요"))
                .andExpect(status().isCreated());
        send(userId, Map.of("surface", "APP", "category", "INTERVIEW", "message", "인덱스가 안 타는 경우를 물었어요"))
                .andExpect(status().isCreated());

        assertThat(jdbc.queryForMap("select * from feedback where category = 'LESSON_REQUEST'"))
                .containsEntry("surface", "APP").containsEntry("lesson_key", null).containsEntry("section", null)
                .containsEntry("target_text", null);
        assertThat(list()).hasSize(3);
        JsonNode mine = mine(userId);
        assertThat(mine).hasSize(3);
        assertThat(mine.get(0).get("category").asText()).isEqualTo("INTERVIEW");
        assertThat(mine.get(0).get("lessonKey").isNull()).isTrue();

        // 갈래를 고르지 않았거나, 자리와 갈래가 어긋나면 받지 않는다
        send(userId, Map.of("surface", "APP", "message", "갈래가 없어요")).andExpect(status().isBadRequest());
        send(userId, Map.of("surface", "APP", "category", "WRONG", "message", "다른 자리의 갈래"))
                .andExpect(status().isBadRequest());
        send(userId, Map.of("surface", "LESSON", "category", "SERVICE", "message", "다른 자리의 갈래",
                "lessonKey", "review")).andExpect(status().isBadRequest());
        assertThat(list()).hasSize(3);
    }

    @Test
    void 첫_3일_복습과_레슨_졸업_뒤에_한_번씩만_묻는다() throws Exception {
        assertThat(ask(userId)).isNull();
        check(1);
        assertThat(ask(userId)).isNull();

        check(2);
        assertThat(ask(userId)).isEqualTo("DAY3");
        // 화면에 보이기 전에는 물은 것이 아니다. 물었다고 남긴 뒤에는 답하지 않아도 다시 묻지 않는다
        assertThat(ask(userId)).isEqualTo("DAY3");
        asked("DAY3").andExpect(status().isNoContent());
        asked("DAY3").andExpect(status().isNoContent());
        assertThat(ask(userId)).isNull();

        // 레슨의 질문을 모두 졸업해야 한다
        setStage("q1", 5);
        setStage("q2", 5);
        setStage("q3", 4);
        assertThat(ask(userId)).isNull();
        jdbc.update("update core_question_progress set stage = 5, best_stage = 5, due_date = null where user_id = ?", userId);
        assertThat(ask(userId)).isEqualTo("DAY18");
        asked("DAY18").andExpect(status().isNoContent());
        assertThat(ask(userId)).isNull();
        // 다른 사람에게는 영향이 없다
        assertThat(jdbc.queryForObject("select count(*) from feedback_ask where user_id <> ?", Integer.class, userId)).isZero();
    }

    @Test
    void 졸업할_때까지_묻지_못했으면_졸업_질문_하나만_묻는다() throws Exception {
        check(2);
        for (String key : new String[] {"q1", "q2", "q3"}) {
            setStage(key, 5);
        }
        assertThat(ask(userId)).isEqualTo("DAY18");
        asked("DAY18");
        assertThat(ask(userId)).isNull();

        asked("DAY7").andExpect(status().isBadRequest());
        mvc.perform(get("/api/me/feedback/ask")).andExpect(status().isUnauthorized());

        mvc.perform(delete("/api/me").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().is2xxSuccessful());
        assertThat(jdbc.queryForObject("select count(*) from feedback_ask", Integer.class)).isZero();
    }

    @Test
    void 대상을_알_수_없거나_글이_없으면_받지_않는다() throws Exception {
        send(userId, Map.of("surface", "LESSON", "message", "어디인지 몰라요")).andExpect(status().isBadRequest());
        send(userId, Map.of("surface", "LESSON", "message", "키가 이상해요", "lessonKey", "../etc"))
                .andExpect(status().isBadRequest());
        send(userId, Map.of("surface", "PROBLEM", "message", "없는 문제", "questionVersionId", 999999))
                .andExpect(status().isNotFound());
        send(userId, Map.of("surface", "LESSON", "message", "   ", "lessonKey", "review"))
                .andExpect(status().isBadRequest());
        send(userId, Map.of("surface", "LESSON", "message", "가".repeat(2001), "lessonKey", "review"))
                .andExpect(status().isBadRequest());
        send(userId, Map.of("surface", "NOWHERE", "message", "없는 자리", "lessonKey", "review"))
                .andExpect(status().isBadRequest());

        assertThat(jdbc.queryForObject("select count(*) from feedback", Integer.class)).isZero();
    }

    @Test
    void 로그인하지_않으면_남길_수_없다() throws Exception {
        mvc.perform(post("/api/me/feedback").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("surface", "LESSON", "message", "의견", "lessonKey", "review"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 하루에_보낼_수_있는_수를_넘으면_막고_다음_날에는_다시_받는다() throws Exception {
        Map<String, Object> body = Map.of("surface", "LESSON", "message", "의견", "lessonKey", "review");
        for (int i = 0; i < Feedbacks.DAILY_LIMIT; i++) {
            send(userId, body).andExpect(status().isCreated());
        }
        send(userId, body).andExpect(status().isTooManyRequests());
        // 다른 사람은 따로 센다
        send(admin, body).andExpect(status().isCreated());

        clock.advance(java.time.Duration.ofDays(1));
        send(userId, body).andExpect(status().isCreated());
    }

    @Test
    void 운영자는_아직_보지_않은_의견부터_보고_상태를_바꾼다() throws Exception {
        send(userId, Map.of("surface", "LESSON", "message", "첫째", "lessonKey", "review", "section", "q1"));
        send(userId, Map.of("surface", "LESSON", "message", "둘째", "lessonKey", "review", "section", "q2",
                "context", Map.of("고른 답", "O")));
        long first = jdbc.queryForObject("select id from feedback where message = '첫째'", Long.class);
        long second = jdbc.queryForObject("select id from feedback where message = '둘째'", Long.class);

        JsonNode list = list();
        assertThat(list).hasSize(2);
        assertThat(list(admin, "").get("open").asInt()).isEqualTo(2);
        assertThat(list.get(0).get("id").asLong()).isEqualTo(second);
        assertThat(list.get(0).get("lessonKey").asText()).isEqualTo("dev/review");
        assertThat(list.get(0).get("lessonTitle").asText()).isEqualTo("복습 시험용 레슨");
        assertThat(list.get(0).get("context").get("고른 답").asText()).isEqualTo("O");
        assertThat(list.get(0).get("status").asText()).isEqualTo("OPEN");
        // 누가 썼는지는 내주지 않는다
        assertThat(list.get(0).has("userId")).isFalse();

        mark(admin, second, "{\"status\": \"DONE\"}").andExpect(status().isNoContent());

        list = list();
        assertThat(list.get(0).get("id").asLong()).isEqualTo(first);
        assertThat(list.get(1).get("status").asText()).isEqualTo("DONE");
        assertThat(list.get(1).get("resolvedAt").isNull()).isFalse();

        // 되돌릴 수 있다
        mark(admin, second, "{\"status\": \"OPEN\"}").andExpect(status().isNoContent());
        assertThat(jdbc.queryForMap("select status, resolved_at from feedback where id = ?", second))
                .containsEntry("status", "OPEN").containsEntry("resolved_at", null);

        mark(admin, second, "{\"status\": \"LATER\"}").andExpect(status().isBadRequest());
        mark(admin, second, "").andExpect(status().isBadRequest());
        mark(admin, 999999, "{\"status\": \"DONE\"}").andExpect(status().isNotFound());
    }

    @Test
    void 운영_화면의_목록은_상태와_갈래로_거르고_페이지로_나눈다() throws Exception {
        for (int i = 1; i <= 5; i++) {
            send(userId, Map.of("surface", "LESSON", "message", "본문 " + i, "lessonKey", "review", "category", "UNCLEAR"));
        }
        send(userId, Map.of("surface", "APP", "message", "서비스 의견", "category", "SERVICE"));
        long done = jdbc.queryForObject("select id from feedback where message = '본문 1'", Long.class);
        mark(admin, done, "{\"status\": \"DONE\", \"reply\": \"고쳤어요\"}").andExpect(status().isNoContent());

        // 기본은 처리 전, 새 것부터
        JsonNode page = list(admin, "?size=2");
        assertThat(page.get("rows")).hasSize(2);
        assertThat(page.get("rows").get(0).get("message").asText()).isEqualTo("서비스 의견");
        assertThat(page.get("total").asInt()).isEqualTo(5);
        assertThat(page.get("open").asInt()).isEqualTo(5);
        assertThat(page.get("closed").asInt()).isEqualTo(1);
        assertThat(list(admin, "?size=2&page=3").get("rows").get(0).get("message").asText()).isEqualTo("본문 2");
        assertThat(list(admin, "?size=2&page=4").get("rows")).isEmpty();

        JsonNode closed = list(admin, "?status=CLOSED");
        assertThat(closed.get("rows")).hasSize(1);
        assertThat(closed.get("rows").get(0).get("reply").asText()).isEqualTo("고쳤어요");
        assertThat(list(admin, "?status=ALL").get("total").asInt()).isEqualTo(6);

        // 갈래로 거르면 탭의 수도 그 갈래 안에서 센다
        JsonNode service = list(admin, "?status=ALL&category=SERVICE");
        assertThat(service.get("rows")).hasSize(1);
        assertThat(service.get("open").asInt()).isEqualTo(1);
        assertThat(service.get("closed").asInt()).isZero();

        for (String bad : new String[] {"?status=LATER", "?category=NOPE", "?page=0", "?size=301", "?page=x"}) {
            mvc.perform(get("/api/admin/feedback" + bad).header("X-Dev-User-Id", admin)).andExpect(status().isBadRequest());
        }
        // 관리자가 아니면 값이 틀려도 404
        mvc.perform(get("/api/admin/feedback?status=LATER").header("X-Dev-User-Id", userId))
                .andExpect(status().isNotFound());
    }

    @Test
    void 보낸_사람은_자기_의견의_상태와_답만_본다() throws Exception {
        send(userId, Map.of("surface", "LESSON", "message", "내 의견", "lessonKey", "review", "section", "q1"));
        send(admin, Map.of("surface", "LESSON", "message", "남의 의견", "lessonKey", "review"));
        long id = jdbc.queryForObject("select id from feedback where message = '내 의견'", Long.class);

        JsonNode mine = mine(userId);
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).get("message").asText()).isEqualTo("내 의견");
        assertThat(mine.get(0).get("lessonTitle").asText()).isEqualTo("복습 시험용 레슨");
        assertThat(mine.get(0).get("status").asText()).isEqualTo("OPEN");
        assertThat(mine.get(0).get("reply").isNull()).isTrue();

        mark(admin, id, json.writeValueAsString(Map.of("status", "DONE", "reply", "  말을 바꿨어요  ")))
                .andExpect(status().isNoContent());
        mine = mine(userId);
        assertThat(mine.get(0).get("status").asText()).isEqualTo("DONE");
        assertThat(mine.get(0).get("reply").asText()).isEqualTo("말을 바꿨어요");
        assertThat(mine.get(0).get("resolvedAt").isNull()).isFalse();

        // 빈 답은 없는 것이고, 너무 긴 답은 받지 않는다
        mark(admin, id, "{\"status\": \"DONE\", \"reply\": \" \"}").andExpect(status().isNoContent());
        assertThat(mine(userId).get(0).get("reply").isNull()).isTrue();
        mark(admin, id, json.writeValueAsString(Map.of("status", "DONE", "reply", "가".repeat(501))))
                .andExpect(status().isBadRequest());

        // 다시 열면 답도 지운다
        mark(admin, id, "{\"status\": \"DISMISSED\", \"reply\": \"그대로 둬요\"}").andExpect(status().isNoContent());
        mark(admin, id, "{\"status\": \"OPEN\", \"reply\": \"그대로 둬요\"}").andExpect(status().isNoContent());
        assertThat(mine(userId).get(0).get("reply").isNull()).isTrue();

        mvc.perform(get("/api/me/feedback")).andExpect(status().isUnauthorized());
    }

    @Test
    void 관리자가_아니면_의견_목록도_상태_바꾸기도_없는_주소다() throws Exception {
        send(userId, Map.of("surface", "LESSON", "message", "의견", "lessonKey", "review"));
        long id = jdbc.queryForObject("select id from feedback", Long.class);

        mvc.perform(get("/api/admin/feedback").header("X-Dev-User-Id", userId)).andExpect(status().isNotFound());
        mvc.perform(get("/api/admin/feedback")).andExpect(status().isNotFound());
        mark(userId, id, "{\"status\": \"DONE\"}").andExpect(status().isNotFound());
        // 잘못된 본문을 보내도 주소가 있다는 것이 드러나지 않는다
        mark(userId, id, "{").andExpect(status().isNotFound());
        mvc.perform(post("/api/admin/feedback").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isNotFound());

        assertThat(jdbc.queryForObject("select status from feedback", String.class)).isEqualTo("OPEN");
    }

    @Test
    void 계정을_지우면_남긴_의견도_지운다() throws Exception {
        send(userId, Map.of("surface", "LESSON", "message", "의견", "lessonKey", "review"));
        send(admin, Map.of("surface", "LESSON", "message", "운영자의 의견", "lessonKey", "review"));

        mvc.perform(delete("/api/me").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isNoContent());

        assertThat(jdbc.queryForList("select message from feedback", String.class)).containsExactly("운영자의 의견");
    }

    private ResultActions send(long as, Map<String, Object> body) throws Exception {
        return mvc.perform(post("/api/me/feedback").header("X-Dev-User-Id", as).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    @Test
    void 작업이_보낸_처리_결과를_한_번에_반영한다() throws Exception {
        long userId = createUser("학습자");
        for (String message : new String[] {"첫째", "둘째"}) {
            send(userId, Map.of("surface", "LESSON", "message", message, "lessonKey", "review", "section", "q1"));
        }
        long first = jdbc.queryForObject("select id from feedback where message = '첫째'", Long.class);
        long second = jdbc.queryForObject("select id from feedback where message = '둘째'", Long.class);
        String both = json.writeValueAsString(Map.of("results", List.of(
                Map.of("id", first, "status", "DONE", "reply", "말을 바꿨어요"),
                Map.of("id", second, "status", "DISMISSED"))));

        // 확인할 수 없는 쪽은 본문이 무엇이든 401
        results(null, both).andExpect(status().isUnauthorized());
        results("Bearer other", "{").andExpect(status().isUnauthorized());
        // 하나라도 잘못되면 아무것도 바꾸지 않는다
        results("Bearer actions-ok", json.writeValueAsString(Map.of("results", List.of(
                Map.of("id", first, "status", "DONE"), Map.of("id", 999999, "status", "DONE")))))
                .andExpect(status().isNotFound());
        for (String bad : new String[] {"", "{}", "{\"results\": []}", "{\"results\": [{\"id\": 1}]}",
                "{\"results\": [{\"id\": 1, \"status\": \"LATER\"}]}"}) {
            results("Bearer actions-ok", bad).andExpect(status().isBadRequest());
        }
        assertThat(jdbc.queryForObject("select count(*) from feedback where status = 'OPEN'", Integer.class)).isEqualTo(2);

        results("Bearer actions-ok", json.writeValueAsString(Map.of("results", List.of(
                Map.of("id", first, "status", "DONE", "changes", List.of(Map.of("before", "전"))))))).andExpect(status().isBadRequest());
        results("Bearer actions-ok", both).andExpect(status().isOk());
        assertThat(jdbc.queryForMap("select status, reply from feedback where id = ?", first))
                .containsEntry("status", "DONE").containsEntry("reply", "말을 바꿨어요");
        assertThat(jdbc.queryForMap("select status, reply from feedback where id = ?", second))
                .containsEntry("status", "DISMISSED").containsEntry("reply", null);

        // 바꾼 문장은 운영 화면의 목록에 나온다. 화면에서 답만 고쳐도 남고, 다시 열면 지운다
        results("Bearer actions-ok", json.writeValueAsString(Map.of("results", List.of(Map.of("id", first, "status", "DONE",
                "reply", "말을 바꿨어요", "changes", List.of(Map.of("where", "빈칸 1", "before", " 구멍으로 남아요 ",
                        "after", "빈 번호가 생겨요"))))))).andExpect(status().isOk());
        JsonNode changes = null;
        for (JsonNode row : list(admin, "?status=CLOSED").get("rows")) {
            if (row.get("id").asLong() == first) {
                changes = row.get("changes");
            }
        }
        assertThat(changes).hasSize(1);
        assertThat(changes.get(0).get("where").asText()).isEqualTo("빈칸 1");
        assertThat(changes.get(0).get("before").asText()).isEqualTo("구멍으로 남아요");
        mark(admin, first, "{\"status\": \"DONE\", \"reply\": \"고쳐 적은 답\"}").andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select changes is not null from feedback where id = ?", Boolean.class, first)).isTrue();
        mark(admin, first, "{\"status\": \"OPEN\"}").andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select changes is null from feedback where id = ?", Boolean.class, first)).isTrue();
        // 보내는 사람에게는 내주지 않는다
        assertThat(mine(userId).get(0).has("changes")).isFalse();
    }

    /** GitHub Actions는 쿠키도 CSRF 토큰도 없이 부른다 */
    private ResultActions results(String authorization, String body) throws Exception {
        var request = post("/api/feedback/results").contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(authorization == null ? request : request.header("Authorization", authorization));
    }

    private ResultActions mark(long as, long id, String body) throws Exception {
        return mvc.perform(put("/api/admin/feedback/" + id + "/status").header("X-Dev-User-Id", as).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String ask(long as) throws Exception {
        JsonNode moment = json.readTree(mvc.perform(get("/api/me/feedback/ask").header("X-Dev-User-Id", as))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("moment");
        return moment.isNull() ? null : moment.asText();
    }

    private ResultActions asked(String moment) throws Exception {
        return mvc.perform(put("/api/me/feedback/ask/" + moment).header("X-Dev-User-Id", userId).with(csrf()));
    }

    /** 첫째 질문을 stage 단계에서 복습했다는 기록 */
    private void check(int stage) {
        jdbc.update("""
                insert into answer_submission (user_id, question_version_id, client_submission_id, selected, correct,
                    service_date, submitted_at)
                select ?, current_version_id, gen_random_uuid(), '1', true, date '2026-11-20', now()
                from question where external_key = 'dev/review/a1'
                """, userId);
        jdbc.update("""
                insert into review_check (user_id, core_question_id, kind, passed, stage_before, stage_after, due_date,
                    answer_submission_id, service_date, checked_at)
                select ?, c.id, 'PROBLEM', true, ?, ?, date '2026-11-20', (select max(id) from answer_submission),
                    date '2026-11-20', now()
                from core_question c where c.external_key = 'dev/review/q1'
                """, userId, stage, stage + 1);
    }

    /** 질문의 복습 단계를 stage로 둔다. 5면 졸업이다 */
    private void setStage(String coreKey, int stage) {
        jdbc.update("""
                insert into core_question_progress (user_id, core_question_id, stage, best_stage, learned_on, due_date, updated_at)
                select ?, id, ?, ?, date '2026-11-17', case when ? = 5 then null else date '2026-12-05' end, now()
                from core_question where external_key = ?
                """, userId, stage, stage, stage, "dev/review/" + coreKey);
    }

    private JsonNode mine(long as) throws Exception {
        return json.readTree(mvc.perform(get("/api/me/feedback").header("X-Dev-User-Id", as))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    /** 모든 상태의 의견. 처리 전이 먼저다 */
    private JsonNode list() throws Exception {
        return list(admin, "?status=ALL").get("rows");
    }

    private JsonNode list(long as, String query) throws Exception {
        return json.readTree(mvc.perform(get("/api/admin/feedback" + query).header("X-Dev-User-Id", as))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}

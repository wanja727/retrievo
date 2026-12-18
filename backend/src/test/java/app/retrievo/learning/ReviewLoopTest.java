package app.retrievo.learning;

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
import java.time.Duration;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 핵심 질문 단위의 복습 (ADR-027): 배운 날에 그 질문의 문제를 맞히면 다음 날 첫 복습이 잡히고,
 * 1일, 3일, 7일, 18일 뒤에 직접 답해서 확인한다. 네 번 통과하면 졸업한다. 포인트가 없는 질문만 문제로 확인한다.
 * 시작 시각은 2026-11-17 10:00 KST (서비스 날짜 2026-11-17).
 * 문제 파일(content/review.yaml)의 q1은 포인트 둘, q2는 포인트 하나, q3은 포인트가 없다. 모든 문제의 정답은 1번이다.
 */
class ReviewLoopTest extends IntegrationTest {

    private static final LocalDate DAY0 = LocalDate.of(2026, 11, 17);

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper json;

    @Autowired
    ContentImporter importer;

    @Autowired
    CoreQuestionBackfill backfill;

    long userId;

    @BeforeEach
    void setUp() throws Exception {
        importer.importYaml("review.yaml",
                new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8));
        userId = createUser("tester");
    }

    @Test
    void 배운_날_문제를_맞힌_질문만_다음_날_복습이_잡힌다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "2", "LESSON");

        assertThat(today().get("items")).isEmpty();
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("due_date", date(DAY0.plusDays(1)));
        assertThat(count("core_question_progress")).isEqualTo(1);

        nextDays(1);
        JsonNode items = today().get("items");
        assertThat(items).hasSize(1);
        JsonNode item = items.get(0);
        assertThat(item.get("anchor").asText()).isEqualTo("q1");
        assertThat(item.get("lessonKey").asText()).isEqualTo("review");
        assertThat(item.get("text").asText()).isEqualTo("첫째 질문은 무엇인가요?");
        // 포인트와 모범 답은 답을 내기 전에는 주지 않는다
        assertThat(item.has("points")).isFalse();
        assertThat(item.has("answer")).isFalse();
    }

    @Test
    void 복습은_문제가_아니라_핵심_질문을_묻고_통과하면_다음_간격으로_간다() throws Exception {
        answerProblem("b1", "1", "LESSON");
        nextDays(1);

        // 안 푼 문제가 남아 있어도 질문에 직접 답하게 한다. q2는 빈칸 문장이 없어 말이나 글로 답한다
        JsonNode item = only();
        assertThat(item.get("kind").asText()).isEqualTo("EXPLAIN");
        assertThat(item.get("problem").isNull()).isTrue();

        JsonNode result = body(explain("q2", "전부"));
        assertThat(result.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(result.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(3).toString());

        JsonNode after = today();
        assertThat(after.get("items")).isEmpty();
        assertThat(after.get("doneToday").asInt()).isEqualTo(1);
        assertThat(jdbc.queryForMap("select kind, passed, stage_before, stage_after from review_check"))
                .containsEntry("kind", "EXPLAIN").containsEntry("passed", true)
                .containsEntry("stage_before", 1).containsEntry("stage_after", 2);
    }

    @Test
    void 적용_문제는_오늘_통과한_질문의_안_푼_문제이고_일정을_바꾸지_않는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        assertThat(applications()).isEmpty();
        nextDays(1);
        // 아직 답하지 않은 질문의 문제는 내지 않는다
        assertThat(applications()).isEmpty();

        // 놓친 질문(q1)의 문제도 내지 않는다
        body(explain("q1", "모르겠어요"));
        body(explain("q2", "전부"));
        JsonNode applications = applications();
        assertThat(applications).hasSize(1);
        JsonNode first = applications.get(0);
        assertThat(first.get("text").asText()).isEqualTo("둘째 질문은 무엇인가요?");
        assertThat(first.get("lessonKey").asText()).isEqualTo("review");
        assertThat(first.get("anchor").asText()).isEqualTo("q2");
        assertThat(first.get("problem").get("body").asText()).isEqualTo("둘째 질문의 둘째 문제");
        assertThat(first.get("problem").has("answer")).isFalse();

        // 레슨을 다 끝내지 않았어도(q3을 배우지 않았다) 배운 질문의 문제는 풀 수 있다. 틀려도 일정은 그대로다
        Map<String, Object> before = progress("q2");
        JsonNode wrong = body(submitProblem(first.get("problem").get("questionVersionId").asLong(), "2", "PRACTICE"));
        assertThat(wrong.get("correct").asBoolean()).isFalse();
        assertThat(wrong.get("review").isNull()).isTrue();
        assertThat(progress("q2")).isEqualTo(before);
        assertThat(count("review_check")).isEqualTo(2);
        // 최근 기억률에도 넣지 않는다
        assertThat(getJson("/api/me/home").get("recall").get("total").asInt()).isEqualTo(2);

        // 다음 복습 뒤에는 남은 문제가 나오고, 다 풀었으면 나오지 않는다
        nextDays(2);
        body(explain("q2", "전부"));
        JsonNode second = applications().get(0);
        assertThat(second.get("problem").get("body").asText()).isEqualTo("둘째 질문의 셋째 문제");
        body(submitProblem(second.get("problem").get("questionVersionId").asLong(), "1", "PRACTICE"));
        nextDays(4);
        body(explain("q2", "전부"));
        assertThat(applications()).isEmpty();
    }

    @Test
    void 적용_문제는_하루_세_개까지이고_졸업에_가까운_질문부터_낸다() throws Exception {
        importer.importYaml("apply.yaml", applyQuestions(5));
        for (int i = 1; i <= 5; i++) {
            body(submitProblem(version("dev/apply/p" + i + "a"), "1", "LESSON"));
        }
        long last = jdbc.queryForObject(
                "select id from core_question where external_key = 'dev/apply/q5'", Long.class);
        jdbc.update("update core_question_progress set stage = 4, best_stage = 4 where core_question_id = ?", last);
        nextDays(1);
        for (JsonNode item : today().get("items")) {
            String answer = json.writeValueAsString(Map.of("clientSubmissionId", UUID.randomUUID(),
                    "coreQuestionId", item.get("coreQuestionId").asLong(), "answer", "전부"));
            body(postExplanation(answer));
        }

        JsonNode applications = applications();
        assertThat(applications).hasSize(3);
        assertThat(applications.get(0).get("anchor").asText()).isEqualTo("q5");
        assertThat(applications.get(1).get("anchor").asText()).isEqualTo("q1");
        assertThat(applications.get(2).get("anchor").asText()).isEqualTo("q2");

        // 중간에 나갔다 돌아오면 남은 것만 준다
        body(submitProblem(applications.get(0).get("problem").get("questionVersionId").asLong(), "1", "PRACTICE"));
        assertThat(applications()).hasSize(2);
        for (JsonNode application : applications()) {
            body(submitProblem(application.get("problem").get("questionVersionId").asLong(), "1", "PRACTICE"));
        }
        assertThat(applications()).isEmpty();
    }

    @Test
    void 적용_문제는_로그인해야_받는다() throws Exception {
        mvc.perform(get("/api/me/reviews/applications")).andExpect(status().isUnauthorized());
    }

    @Test
    void 설명으로_확인하면_포인트마다_판정과_모범_답을_받는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);
        // q1은 빈칸 문장이 있어 빈칸 채우기로 묻는다. 글로 낸 답도 그 질문의 복습으로 받는다 (빈칸 문장이 없던 때의 화면이 보내는 답)
        assertThat(today().get("items").get(0).get("kind").asText()).isEqualTo("BLANKS");

        JsonNode result = body(explain("q1", "포인트1을 말하고 포인트2도 말했어요"));

        assertThat(result.get("passed").asBoolean()).isTrue();
        assertThat(result.get("method").asText()).isEqualTo("AI");
        assertThat(result.get("points")).hasSize(2);
        assertThat(result.get("points").get(0).get("point").asText()).isEqualTo("첫째 질문의 첫 포인트예요");
        assertThat(result.get("points").get(0).get("included").asBoolean()).isTrue();
        assertThat(result.get("points").get(0).get("comment").asText()).isEqualTo("들어 있어요");
        assertThat(result.get("modelAnswer").asText()).isEqualTo("첫째 질문의 모범 답이에요.");
        assertThat(result.get("lessonKey").asText()).isEqualTo("review");
        assertThat(result.get("anchor").asText()).isEqualTo("q1");
        assertThat(result.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(result.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(3).toString());

        // 답의 원문과 채점 정보를 남긴다
        assertThat(jdbc.queryForMap("select method, answer_text, model, input_tokens from explanation_answer"))
                .containsEntry("method", "AI").containsEntry("answer_text", "포인트1을 말하고 포인트2도 말했어요")
                .containsEntry("model", "claude-haiku-5-5").containsEntry("input_tokens", 100);
        assertThat(jdbc.queryForObject("select kind from review_check", String.class)).isEqualTo("EXPLAIN");
    }

    @Test
    void 포인트가_하나라도_빠지면_놓친_것이고_다음_날_다시_묻는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);

        JsonNode missed = body(explain("q1", "포인트1만 말했어요"));
        assertThat(missed.get("passed").asBoolean()).isFalse();
        assertThat(missed.get("points").get(1).get("included").asBoolean()).isFalse();
        assertThat(missed.get("review").get("stage").asInt()).isEqualTo(1);
        assertThat(missed.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(2).toString());
        assertThat(missed.get("review").get("relearn").asBoolean()).isFalse();

        // 그날 다시 답한 것은 연습이다. 일정은 바뀌지 않는다
        JsonNode retry = body(explain("q1", "전부 말했어요"));
        assertThat(retry.get("passed").asBoolean()).isTrue();
        assertThat(retry.get("review").isNull()).isTrue();
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1);
        assertThat(count("review_check")).isEqualTo(1);

        // 놓친 질문은 다음 날 설명으로 다시 묻는다. 또 놓치면 그 구간을 다시 배우게 한다
        nextDays(1);
        JsonNode again = today().get("items").get(0);
        assertThat(again.get("kind").asText()).isEqualTo("BLANKS");
        assertThat(again.get("relearn").asBoolean()).isFalse();
        assertThat(body(explain("q1", "모르겠어요")).get("review").get("relearn").asBoolean()).isTrue();

        nextDays(1);
        assertThat(today().get("items").get(0).get("relearn").asBoolean()).isTrue();
        JsonNode passed = body(explain("q1", "전부 말했어요"));
        assertThat(passed.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(passed.get("review").get("relearn").asBoolean()).isFalse();
        assertThat(progress("q1")).containsEntry("misses", 0);
    }

    @Test
    void 놓치면_간격은_처음으로_돌아가지_않고_한_단계만_뒤로_간다() throws Exception {
        answerProblem("b1", "1", "LESSON");
        nextDays(1);
        body(explain("q2", "전부"));
        nextDays(2);
        body(explain("q2", "전부"));
        assertThat(progress("q2")).containsEntry("stage", 3).containsEntry("due_date", date(DAY0.plusDays(7)));

        nextDays(4);
        JsonNode missed = body(explain("q2", "모르겠어요"));
        assertThat(missed.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(missed.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(8).toString());

        nextDays(1);
        JsonNode passed = body(explain("q2", "전부"));
        assertThat(passed.get("review").get("stage").asInt()).isEqualTo(3);
        assertThat(passed.get("review").get("dueDate").asText()).isEqualTo(DAY0.plusDays(12).toString());
        // 가장 높이 도달한 단계는 줄지 않는다
        assertThat(progress("q2")).containsEntry("best_stage", 3);
    }

    @Test
    void 일_삼_칠_십팔일_뒤_네_번_통과하면_졸업한다() throws Exception {
        answerProblem("a1", "1", "LESSON");

        nextDays(1);
        assertThat(only().get("kind").asText()).isEqualTo("BLANKS");
        body(explain("q1", "전부"));

        // 안 푼 문제가 있어도 둘째 복습도 핵심 질문에 직접 답한다
        nextDays(2);
        assertThat(only().get("kind").asText()).isEqualTo("BLANKS");
        body(explain("q1", "전부"));

        nextDays(4);
        assertThat(only().get("kind").asText()).isEqualTo("BLANKS");
        assertThat(only().get("last").asBoolean()).isFalse();
        assertThat(body(explain("q1", "전부")).get("review").get("dueDate").asText())
                .isEqualTo(DAY0.plusDays(18).toString());

        nextDays(10);
        assertThat(today().get("items")).isEmpty();
        nextDays(1);
        assertThat(only().get("kind").asText()).isEqualTo("BLANKS");
        assertThat(only().get("last").asBoolean()).isTrue();
        JsonNode graduated = body(explain("q1", "전부"));
        assertThat(graduated.get("review").get("graduated").asBoolean()).isTrue();
        assertThat(graduated.get("review").get("dueDate").isNull()).isTrue();

        nextDays(30);
        assertThat(today().get("items")).isEmpty();
        Map<String, Object> progress = progress("q1");
        assertThat(progress).containsEntry("stage", 5).containsEntry("best_stage", 5);
        assertThat(progress.get("graduated_at")).isNotNull();
        assertThat(count("review_check")).isEqualTo(4);
    }

    @Test
    void 머릿속으로_답했으면_포인트를_스스로_체크한다() throws Exception {
        long q1 = coreQuestionId("q1");
        // 배우지 않은 질문의 포인트는 볼 수 없다
        mvc.perform(get("/api/me/core-questions/" + q1 + "/answer-key").header("X-Dev-User-Id", userId))
                .andExpect(status().isConflict());

        answerProblem("a1", "1", "LESSON");
        nextDays(1);
        JsonNode key = getJson("/api/me/core-questions/" + q1 + "/answer-key");
        assertThat(key.get("points")).hasSize(2);
        assertThat(key.get("modelAnswer").asText()).isEqualTo("첫째 질문의 모범 답이에요.");

        selfCheck("q1", "[true]").andExpect(status().isBadRequest());
        JsonNode result = body(selfCheck("q1", "[true, true]"));

        assertThat(result.get("passed").asBoolean()).isTrue();
        assertThat(result.get("method").asText()).isEqualTo("SELF");
        assertThat(result.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(grader.calls()).isZero();
        assertThat(jdbc.queryForMap("select method, answer_text, model from explanation_answer"))
                .containsEntry("method", "SELF").containsEntry("answer_text", null).containsEntry("model", null);
    }

    @Test
    void 채점할_수_없으면_503이고_아무것도_기록하지_않는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);
        grader.fail();

        explain("q1", "전부").andExpect(status().isServiceUnavailable());

        assertThat(count("explanation_answer")).isZero();
        assertThat(count("review_check")).isZero();
        assertThat(today().get("items")).hasSize(1);
        // 스스로 체크하기로는 계속할 수 있다
        assertThat(body(selfCheck("q1", "[true, false]")).get("passed").asBoolean()).isFalse();
    }

    @Test
    void 하루_채점_횟수를_넘으면_429이고_스스로_체크하기는_된다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        for (int i = 0; i < 60; i++) {
            explain("q1", "전부").andExpect(status().isOk());
        }

        explain("q1", "전부").andExpect(status().isTooManyRequests());
        selfCheck("q1", "[true, true]").andExpect(status().isOk());
        assertThat(grader.calls()).isEqualTo(60);

        // 한도는 날마다 새로 센다
        nextDays(1);
        explain("q1", "전부").andExpect(status().isOk());
    }

    @Test
    void 같은_설명_답을_다시_보내면_처음_결과를_돌려주고_한번만_반영한다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);
        UUID clientId = UUID.randomUUID();

        JsonNode first = body(explain(clientId, "q1", "전부"));
        JsonNode second = body(explain(clientId, "q1", "모르겠어요"));

        assertThat(second.get("id").asLong()).isEqualTo(first.get("id").asLong());
        assertThat(second.get("passed").asBoolean()).isTrue();
        assertThat(grader.calls()).isEqualTo(1);
        assertThat(count("explanation_answer")).isEqualTo(1);
        assertThat(count("review_check")).isEqualTo(1);
        assertThat(progress("q1")).containsEntry("stage", 2);
    }

    @Test
    void 포인트가_없는_질문은_문제로만_확인한다() throws Exception {
        answerProblem("c1", "1", "LESSON");
        nextDays(1);

        // 문제가 하나뿐이라 이미 푼 문제가 다시 나온다
        JsonNode item = only();
        assertThat(item.get("kind").asText()).isEqualTo("PROBLEM");
        assertThat(item.get("problem").get("body").asText()).isEqualTo("셋째 질문의 배운 날 문제");

        explain("q3", "전부").andExpect(status().isConflict());
        selfCheck("q3", "[true]").andExpect(status().isConflict());
        assertThat(body(submitProblem(version("c1"), "1", "REVIEW")).get("review").get("stage").asInt())
                .isEqualTo(2);
    }

    @Test
    void 빈칸_문장이_있는_질문은_빈칸_채우기로_확인하고_모두_맞히면_통과한다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);

        JsonNode item = only();
        assertThat(item.get("kind").asText()).isEqualTo("BLANKS");
        assertThat(item.get("blanks")).hasSize(2);
        assertThat(item.get("blanks").get(0).asText()).isEqualTo("첫째 질문의 {첫|처음} 줄이에요 (풀이예요)");

        // 받아 주는 다른 답과, 띄어쓰기를 달리 적은 답도 맞다
        JsonNode result = body(blanks("q1", "[[\"처음\"], [\" 두번째 \"]]", "[0, 0]"));
        assertThat(result.get("passed").asBoolean()).isTrue();
        assertThat(result.get("method").asText()).isEqualTo("BLANK");
        assertThat(result.get("points")).hasSize(2);
        assertThat(result.get("modelAnswer").asText()).isEqualTo("첫째 질문의 모범 답이에요.");
        assertThat(result.get("review").get("stage").asInt()).isEqualTo(2);
        assertThat(progress("q1")).containsEntry("stage", 2).containsEntry("due_date", date(DAY0.plusDays(3)));

        // 복습 기록에는 직접 답한 확인으로 남고, 적은 말은 답에 남는다
        assertThat(jdbc.queryForObject("select kind from review_check", String.class)).isEqualTo("EXPLAIN");
        assertThat(jdbc.queryForObject("select answer_text from explanation_answer", String.class))
                .contains("처음").contains("두번째");
        assertThat(today().get("items")).isEmpty();
    }

    @Test
    void 빈칸의_첫_힌트까지는_보고_맞혀도_통과이고_졸업_확인은_힌트_없이_맞혀야_한다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);

        // 첫 줄은 초성 힌트를 보고 맞혔다
        JsonNode hinted = body(blanks("q1", "[[\"첫\"], [\"둘째\"]]", "[1, 0]"));
        assertThat(hinted.get("passed").asBoolean()).isTrue();
        assertThat(hinted.get("points").get(0).get("included").asBoolean()).isTrue();
        assertThat(progress("q1")).containsEntry("stage", 2);
        // 본 힌트는 통과여도 그대로 남긴다
        assertThat(jdbc.queryForObject("select answer_text from explanation_answer", String.class))
                .contains("\"hints\":[1,0]");

        nextDays(2);
        body(blanks("q1", "[[\"첫\"], [\"둘째\"]]", "[0, 0]"));
        nextDays(4);
        assertThat(body(blanks("q1", "[[\"첫\"], [\"둘째\"]]", "[0, 1]")).get("review").get("stage").asInt())
                .isEqualTo(4);

        // 졸업 확인에서는 같은 힌트도 놓친 것이다
        nextDays(11);
        assertThat(only().get("last").asBoolean()).isTrue();
        JsonNode last = body(blanks("q1", "[[\"첫\"], [\"둘째\"]]", "[1, 0]"));
        assertThat(last.get("passed").asBoolean()).isFalse();
        assertThat(last.get("points").get(0).get("included").asBoolean()).isFalse();
        assertThat(last.get("points").get(1).get("included").asBoolean()).isTrue();
        assertThat(progress("q1")).containsEntry("stage", 3).containsEntry("misses", 1);
    }

    @Test
    void 빈칸을_틀리거나_힌트를_더_보면_놓친_것이다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);

        // 첫 줄은 첫 글자 힌트까지 보고 맞혔고, 둘째 줄은 받아 주지 않는 말로 적었다
        JsonNode result = body(blanks("q1", "[[\"첫\"], [\"2번째\"]]", "[2, 0]"));
        assertThat(result.get("passed").asBoolean()).isFalse();
        assertThat(result.get("points").get(0).get("included").asBoolean()).isFalse();
        assertThat(result.get("points").get(1).get("included").asBoolean()).isFalse();
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("misses", 1);
    }

    @Test
    void 빈칸_답은_줄과_빈칸의_수가_맞아야_하고_빈칸_문장이_없는_질문에는_낼_수_없다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        nextDays(1);

        blanks("q1", "[[\"첫\"]]", "[0]").andExpect(status().isBadRequest());
        blanks("q1", "[[\"첫\", \"둘째\"], [\"둘째\"]]", "[0, 0]").andExpect(status().isBadRequest());
        blanks("q1", "[[\"첫\"], [\"둘째\"]]", "[0]").andExpect(status().isBadRequest());
        blanks("q2", "[[\"첫\"]]", "[0]").andExpect(status().isConflict());
        assertThat(count("explanation_answer")).isZero();
    }

    @Test
    void 면접_대비_연습으로_낸_답은_복습이_오늘_예정되어_있어도_일정을_바꾸지_않는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        nextDays(1);
        Map<String, Object> before = progress("q1");

        String body = json.writeValueAsString(Map.of("clientSubmissionId", UUID.randomUUID(),
                "coreQuestionId", coreQuestionId("q1"), "answer", "전부", "practice", true));
        JsonNode result = body(postExplanation(body));
        assertThat(result.get("review").isNull()).isTrue();
        assertThat(progress("q1")).isEqualTo(before);
        assertThat(count("review_check")).isZero();
        // 오늘의 복습에는 그대로 남아 있다
        assertThat(only().get("anchor").asText()).isEqualTo("q1");
    }

    @Test
    void 오늘_복습이_예정되지_않은_질문에_복습으로_답하면_거부한다() throws Exception {
        answerProblem("a1", "1", "LESSON");

        submitProblem(version("a2"), "1", "REVIEW").andExpect(status().isConflict());

        // 거부된 답은 기록하지 않는다
        assertThat(count("answer_submission")).isEqualTo(1);
        assertThat(count("review_check")).isZero();
    }

    @Test
    void 같은_레슨의_질문은_놓친_것이_있어도_질문_순서대로_묻는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        nextDays(1);
        body(explain("q1", "전부"));
        body(explain("q2", "모르겠어요"));

        // q1은 3일째, 놓친 q2는 2일째가 예정일이다. 3일째에 함께 보면 q1 다음에 q2가 나온다:
        // 한 레슨의 질문은 앞 질문 위에 쌓여서, 놓친 것을 앞세우지 않는다. 놓친 질문은 레슨 사이의 순서에서만 앞선다 (CoreQuestionProgressesOrderTest)
        nextDays(2);
        JsonNode items = today().get("items");
        assertThat(items).hasSize(2);
        assertThat(items.get(0).get("anchor").asText()).isEqualTo("q1");
        assertThat(items.get(1).get("anchor").asText()).isEqualTo("q2");
        assertThat(items.get(1).get("kind").asText()).isEqualTo("EXPLAIN");
    }

    @Test
    void 하루에_묻는_질문은_스무_개까지이고_나머지는_다음으로_넘긴다() throws Exception {
        importer.importYaml("many.yaml", manyQuestions(23));
        for (int i = 1; i <= 23; i++) {
            body(submitProblem(version("dev/many/p" + i), "1", "LESSON"));
        }
        nextDays(1);

        JsonNode first = today();
        assertThat(first.get("items")).hasSize(20);
        assertThat(first.get("later").asInt()).isEqualTo(3);

        for (int i = 0; i < 2; i++) {
            body(submitProblem(first.get("items").get(i).get("problem").get("questionVersionId").asLong(), "1",
                    "REVIEW"));
        }
        JsonNode second = today();
        assertThat(second.get("doneToday").asInt()).isEqualTo(2);
        assertThat(second.get("items")).hasSize(18);
        assertThat(second.get("later").asInt()).isEqualTo(3);
    }

    @Test
    void 하루_한도를_채운_뒤에도_넘긴_질문을_더_달라고_하면_준다() throws Exception {
        importer.importYaml("many.yaml", manyQuestions(23));
        for (int i = 1; i <= 23; i++) {
            body(submitProblem(version("dev/many/p" + i), "1", "LESSON"));
        }
        nextDays(1);
        for (JsonNode item : today().get("items")) {
            body(submitProblem(item.get("problem").get("questionVersionId").asLong(), "1", "REVIEW"));
        }

        // 오늘 몫은 끝났다. 넘긴 질문은 오늘 할 일에 넣지 않는다
        assertThat(today().get("items")).isEmpty();
        assertThat(today().get("later").asInt()).isEqualTo(3);
        JsonNode home = getJson("/api/me/home");
        assertThat(home.get("checksDone").asInt()).isEqualTo(20);
        assertThat(home.get("checksTotal").asInt()).isEqualTo(20);
        assertThat(home.get("checksLater").asInt()).isEqualTo(3);

        // 더 달라고 하면 복습할 때가 된 질문만 준다. 10개를 청해도 남은 것은 3개다
        JsonNode more = getJson("/api/me/reviews/today?extra=10");
        assertThat(more.get("items")).hasSize(3);
        assertThat(more.get("later").asInt()).isZero();
        for (JsonNode item : more.get("items")) {
            JsonNode result = body(submitProblem(item.get("problem").get("questionVersionId").asLong(), "1",
                    "REVIEW"));
            // 더 한 복습도 일정에 반영된다
            assertThat(result.get("review").get("stage").asInt()).isEqualTo(2);
        }
        JsonNode after = getJson("/api/me/home");
        assertThat(after.get("checksDone").asInt()).isEqualTo(23);
        assertThat(after.get("checksTotal").asInt()).isEqualTo(23);
        assertThat(after.get("checksLater").asInt()).isZero();

        mvc.perform(get("/api/me/reviews/today?extra=51").header("X-Dev-User-Id", userId))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/me/reviews/today?extra=-1").header("X-Dev-User-Id", userId))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 하루_학습량을_올리면_그날부터_복습_한도와_새_레슨_수가_늘고_지난_날은_그대로다() throws Exception {
        importer.importYaml("many.yaml", manyQuestions(46));
        for (int i = 1; i <= 46; i++) {
            body(submitProblem(version("dev/many/p" + i), "1", "LESSON"));
        }
        JsonNode pace = getJson("/api/me/home").get("pace");
        assertThat(pace.get("lessons").asInt()).isEqualTo(1);
        assertThat(pace.get("reviewLimit").asInt()).isEqualTo(20);
        assertThat(pace.get("reviewsPerLesson").asInt()).isEqualTo(20);
        assertThat(pace.get("maxLessons").asInt()).isEqualTo(5);

        // 다음 날: 레슨 1개 학습량으로 한도 20개를 채웠다. 26개를 넘겼어도 복습을 남기지 않은 날이다
        nextDays(1);
        assertThat(today().get("items")).hasSize(20);
        for (JsonNode item : today().get("items")) {
            body(submitProblem(item.get("problem").get("questionVersionId").asLong(), "1", "REVIEW"));
        }
        assertThat(getJson("/api/me/home").get("weekSolved").get(1).get("cleared").asBoolean()).isTrue();

        // 그다음 날 학습량을 레슨 2개로 올린다. 한도가 40개가 된다
        nextDays(1);
        JsonNode chosen = body(choosePace(2));
        assertThat(chosen.get("lessons").asInt()).isEqualTo(2);
        assertThat(chosen.get("reviewLimit").asInt()).isEqualTo(40);
        JsonNode second = today();
        assertThat(second.get("items")).hasSize(26);
        assertThat(second.get("later").asInt()).isZero();
        JsonNode home = getJson("/api/me/home");
        assertThat(home.get("pace").get("lessons").asInt()).isEqualTo(2);
        assertThat(home.get("checksTotal").asInt()).isEqualTo(26);

        // 20개만 하면 오늘은 복습을 남긴 날이다. 어제는 어제의 학습량으로 따져서 그대로 남기지 않은 날이다
        for (int i = 0; i < 20; i++) {
            body(submitProblem(second.get("items").get(i).get("problem").get("questionVersionId").asLong(), "1",
                    "REVIEW"));
        }
        JsonNode week = getJson("/api/me/home").get("weekSolved");
        assertThat(week.get(0).get("lessonGoal").asInt()).isEqualTo(1);
        assertThat(week.get(1).get("lessonGoal").asInt()).isEqualTo(1);
        assertThat(week.get(1).get("cleared").asBoolean()).isTrue();
        assertThat(week.get(2).get("lessonGoal").asInt()).isEqualTo(2);
        assertThat(week.get(2).get("cleared").asBoolean()).isFalse();

        // 같은 날 다시 고르면 그날의 값을 바꾼다
        body(choosePace(1));
        assertThat(getJson("/api/me/home").get("weekSolved").get(2).get("cleared").asBoolean()).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from study_pace where user_id = ?", Integer.class, userId))
                .isEqualTo(1);

        choosePace(0).andExpect(status().isBadRequest());
        choosePace(6).andExpect(status().isBadRequest());
    }

    @Test
    void 오늘_화면의_확인_수와_최근_기억률은_핵심_질문의_복습으로_센다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        JsonNode learned = getJson("/api/me/home");
        assertThat(learned.get("checksTotal").asInt()).isZero();
        assertThat(learned.get("recall").get("total").asInt()).isZero();

        nextDays(1);
        JsonNode due = getJson("/api/me/home");
        assertThat(due.get("checksDone").asInt()).isZero();
        assertThat(due.get("checksTotal").asInt()).isEqualTo(2);

        // 설명으로 답한 것도 답을 낸 날과 낸 답으로 센다. 그날 다시 답한 연습은 기억률에 넣지 않는다
        body(explain("q1", "모르겠어요"));
        body(explain("q1", "전부"));
        body(explain("q2", "전부"));
        JsonNode done = getJson("/api/me/home");
        assertThat(done.get("checksDone").asInt()).isEqualTo(2);
        assertThat(done.get("checksTotal").asInt()).isEqualTo(2);
        assertThat(done.get("streak").asInt()).isEqualTo(2);
        assertThat(done.get("retrievals").asInt()).isEqualTo(5);
        assertThat(done.get("recall").get("correct").asInt()).isEqualTo(1);
        assertThat(done.get("recall").get("total").asInt()).isEqualTo(2);
        assertThat(done.get("weekSolved").get(1).get("count").asInt()).isEqualTo(3);

        JsonNode curve = getJson("/api/me/report").get("curve");
        assertThat(curve.get("day1").get("total").asInt()).isEqualTo(2);
        assertThat(curve.get("day1").get("correct").asInt()).isEqualTo(1);
        assertThat(curve.get("day3").get("total").asInt()).isZero();
    }

    @Test
    void 기록은_놓친_질문과_과정별_기억률과_날마다_복습을_남겼는지를_준다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        // 다음 날: q1은 놓치고 q2는 하지 않아 복습을 남겼다
        nextDays(1);
        body(explain("q1", "모르겠어요"));
        // 그다음 날: 둘 다 통과해 남은 복습이 없다
        nextDays(1);
        body(explain("q1", "전부"));
        body(explain("q2", "전부"));

        JsonNode report = getJson("/api/me/report");

        JsonNode weak = getJson("/api/me/home").get("weakQuestions");
        assertThat(weak).hasSize(1);
        assertThat(weak.get(0).get("lessonKey").asText()).isEqualTo("review");
        assertThat(weak.get(0).get("anchor").asText()).isEqualTo("q1");
        assertThat(weak.get(0).get("text").asText()).isEqualTo("첫째 질문은 무엇인가요?");
        assertThat(weak.get(0).get("misses").asInt()).isEqualTo(1);
        assertThat(weak.get(0).get("total").asInt()).isEqualTo(2);
        assertThat(weak.get(0).get("lastMissedOn").asText()).isEqualTo(DAY0.plusDays(1).toString());

        JsonNode units = report.get("unitRecall");
        assertThat(units).hasSize(1);
        assertThat(units.get(0).get("unit").asText()).isEqualTo("시험");
        assertThat(units.get(0).get("correct").asInt()).isEqualTo(2);
        assertThat(units.get(0).get("total").asInt()).isEqualTo(3);

        JsonNode activity = report.get("activity");
        assertThat(activity).hasSize(3);
        // 배운 날: 복습할 것이 없었다
        assertThat(activity.get(0).get("count").asInt()).isEqualTo(2);
        assertThat(activity.get(0).get("reviews").asInt()).isZero();
        assertThat(activity.get(0).get("cleared").asBoolean()).isTrue();
        // q2를 하지 않고 넘긴 날은 지나고 나서도 남긴 날로 보인다
        assertThat(activity.get(1).get("reviews").asInt()).isEqualTo(1);
        assertThat(activity.get(1).get("cleared").asBoolean()).isFalse();
        assertThat(activity.get(2).get("reviews").asInt()).isEqualTo(2);
        assertThat(activity.get(2).get("cleared").asBoolean()).isTrue();

        // 오늘 화면의 이번 주도 같은 값을 준다
        JsonNode week = getJson("/api/me/home").get("weekSolved");
        assertThat(week.get(1).get("cleared").asBoolean()).isFalse();
        assertThat(week.get(2).get("reviews").asInt()).isEqualTo(2);
    }

    @Test
    void 레슨의_단계는_가장_덜_나아간_질문을_따른다() throws Exception {
        // 세 질문을 모두 배우면 레슨은 학습 완료이고, 다음 확인은 내일이다
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        assertThat(lesson().get("stage").asInt()).isZero();
        answerProblem("c1", "1", "LESSON");
        assertThat(lesson().get("stage").asInt()).isEqualTo(1);
        assertThat(lesson().get("dueDate").asText()).isEqualTo(DAY0.plusDays(1).toString());

        // 1일 확인을 모두 통과해도 레슨은 학습 완료 그대로다
        nextDays(1);
        body(explain("q1", "전부"));
        body(explain("q2", "전부"));
        reviewProblem("q3", "1");
        assertThat(lesson().get("stage").asInt()).isEqualTo(1);
        assertThat(lesson().get("dueDate").asText()).isEqualTo(DAY0.plusDays(3).toString());

        // 3일 확인을 둘만 통과하면 그대로이고, 셋 다 통과해야 "3일 뒤에도 기억"이다
        nextDays(2);
        body(explain("q1", "전부"));
        body(explain("q2", "전부"));
        assertThat(lesson().get("stage").asInt()).isEqualTo(1);
        JsonNode last = body(submitProblem(version("c1"), "1", "REVIEW"));
        assertThat(lesson().get("stage").asInt()).isEqualTo(2);
        assertThat(lesson().get("bestStage").asInt()).isEqualTo(2);
        // 레슨의 기억 기록이 늘어난 답에는 전과 후를 함께 준다
        assertThat(last.get("record").get("before").asInt()).isEqualTo(1);
        assertThat(last.get("record").get("after").asInt()).isEqualTo(2);

        // 한 질문을 놓치면 레슨의 단계는 내려가지만 가장 높이 도달한 단계는 줄지 않는다
        nextDays(4);
        body(explain("q1", "모르겠어요"));
        assertThat(lesson().get("stage").asInt()).isEqualTo(1);
        assertThat(lesson().get("bestStage").asInt()).isEqualTo(2);
        assertThat(lesson().get("dueDate").asText()).isEqualTo(DAY0.plusDays(7).toString());
    }

    @Test
    void 카드_복습은_배운_질문_가운데_포인트가_있는_것을_답과_함께_주고_일정을_바꾸지_않는다() throws Exception {
        assertThat(getJson("/api/me/cards")).isEmpty();

        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        answerProblem("c1", "1", "LESSON");

        // q3은 포인트가 없어서 카드로 내지 않는다
        JsonNode cards = getJson("/api/me/cards");
        assertThat(cards).hasSize(2);
        JsonNode first = cards.get(0);
        assertThat(first.get("anchor").asText()).isEqualTo("q1");
        assertThat(first.get("lessonKey").asText()).isEqualTo("review");
        assertThat(first.get("unit").asText()).isEqualTo("시험");
        assertThat(first.get("text").asText()).isEqualTo("첫째 질문은 무엇인가요?");
        assertThat(first.get("points")).hasSize(2);
        assertThat(first.get("blanks")).hasSize(2);
        assertThat(first.get("blanks").get(1).asText()).isEqualTo("첫째 질문의 {둘째|두 번째} 줄이에요");
        assertThat(first.get("modelAnswer").asText()).isEqualTo("첫째 질문의 모범 답이에요.");
        assertThat(first.get("weak").asBoolean()).isFalse();
        assertThat(first.get("missedOn").isNull()).isTrue();
        assertThat(first.get("learnedOn").asText()).isEqualTo(DAY0.toString());
        assertThat(cards.get(1).get("anchor").asText()).isEqualTo("q2");
        // 빈칸 문장이 없는 질문은 null이다. 화면은 뒤집는 카드로 낸다
        assertThat(cards.get(1).get("blanks").isNull()).isTrue();

        // 복습에서 놓친 질문은 약한 카드로 표시한다. 그 뒤에 통과해도 30일 동안은 남는다
        nextDays(1);
        body(explain("q1", "포인트1만 말했어요"));
        nextDays(1);
        body(explain("q1", "포인트1을 말하고 포인트2도 말했어요"));
        cards = getJson("/api/me/cards");
        assertThat(cards.get(0).get("weak").asBoolean()).isTrue();
        // 놓친 날은 마지막으로 놓친 날이다. 그 뒤에 통과한 날이 아니다
        assertThat(cards.get(0).get("missedOn").asText()).isEqualTo(DAY0.plusDays(1).toString());
        assertThat(cards.get(1).get("weak").asBoolean()).isFalse();
        assertThat(cards.get(1).get("missedOn").isNull()).isTrue();

        // 카드를 받아 가는 것만으로는 일정도 기록도 바뀌지 않는다
        Map<String, Object> before = progress("q1");
        int checks = count("review_check");
        getJson("/api/me/cards");
        assertThat(progress("q1")).isEqualTo(before);
        assertThat(count("review_check")).isEqualTo(checks);

        nextDays(ReviewController.CARD_WEAK_DAYS + 1);
        assertThat(getJson("/api/me/cards").get(0).get("weak").asBoolean()).isFalse();
    }

    @Test
    void 다시_볼_카드_표시는_켜고_끌_수_있고_일정을_바꾸지_않는다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        answerProblem("b1", "1", "LESSON");
        long q1 = coreQuestionId("q1");
        assertThat(getJson("/api/me/cards").get(0).get("marked").asBoolean()).isFalse();
        Map<String, Object> before = progress("q1");

        // 같은 표시를 두 번 보내도 한 번이다
        for (int i = 0; i < 2; i++) {
            mvc.perform(put("/api/me/cards/" + q1 + "/mark").header("X-Dev-User-Id", userId).with(csrf()))
                    .andExpect(status().isNoContent());
        }
        assertThat(count("card_mark")).isEqualTo(1);
        JsonNode cards = getJson("/api/me/cards");
        assertThat(cards.get(0).get("marked").asBoolean()).isTrue();
        assertThat(cards.get(1).get("marked").asBoolean()).isFalse();
        assertThat(progress("q1")).isEqualTo(before);

        // 끄면 사라지고, 한 번 더 꺼도 된다
        for (int i = 0; i < 2; i++) {
            mvc.perform(delete("/api/me/cards/" + q1 + "/mark").header("X-Dev-User-Id", userId).with(csrf()))
                    .andExpect(status().isNoContent());
        }
        assertThat(count("card_mark")).isZero();
        assertThat(getJson("/api/me/cards").get(0).get("marked").asBoolean()).isFalse();
    }

    @Test
    void 배우지_않은_질문은_다시_볼_카드로_표시할_수_없다() throws Exception {
        answerProblem("a1", "1", "LESSON");
        mvc.perform(put("/api/me/cards/" + coreQuestionId("q2") + "/mark").header("X-Dev-User-Id", userId).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(put("/api/me/cards/" + coreQuestionId("q1") + "/mark").with(csrf()))
                .andExpect(status().isUnauthorized());
        assertThat(count("card_mark")).isZero();
    }

    @Test
    void 카드_복습은_로그인해야_받는다() throws Exception {
        mvc.perform(get("/api/me/cards")).andExpect(status().isUnauthorized());
    }

    private JsonNode lesson() throws Exception {
        return getJson("/api/me/concepts").get(0);
    }

    @Test
    void 개념_단위로_쌓인_일정을_핵심_질문의_일정으로_옮긴다() throws Exception {
        long conceptId = jdbc.queryForObject("select id from concept where external_key = 'dev/review/core'",
                Long.class);
        // 7일 확인을 기다리던 개념 (옛 2단계)
        jdbc.update("""
                insert into concept_progress (user_id, concept_id, stage, best_stage, learned_on, due_date, updated_at)
                values (?, ?, 2, 2, ?, ?, now())
                """, userId, conceptId, DAY0.minusDays(3), DAY0.plusDays(4));
        // 이미 일정이 있는 질문은 건드리지 않는다
        jdbc.update("""
                insert into core_question_progress
                    (user_id, core_question_id, stage, best_stage, learned_on, due_date, updated_at)
                values (?, ?, 1, 1, ?, ?, now())
                """, userId, coreQuestionId("q1"), DAY0, DAY0.plusDays(1));

        backfill.afterContentImport();
        backfill.afterContentImport();

        assertThat(count("core_question_progress")).isEqualTo(3);
        assertThat(progress("q1")).containsEntry("stage", 1).containsEntry("due_date", date(DAY0.plusDays(1)));
        assertThat(progress("q2")).containsEntry("stage", 3).containsEntry("best_stage", 3)
                .containsEntry("due_date", date(DAY0.plusDays(4)))
                .containsEntry("learned_on", date(DAY0.minusDays(3)));
        assertThat(progress("q3")).containsEntry("stage", 3);
    }

    /** 핵심 질문 count개와 질문마다 문제 하나가 든 문제 파일. 포인트가 없어서 문제로만 확인한다 */
    private static String manyQuestions(int count) {
        StringBuilder yaml = new StringBuilder("""
                subject: {key: dev, name: 개발자 면접}
                lesson: {key: many, title: 질문이 많은 레슨, unit: 시험, order: 2}
                concepts:
                  - {key: core, name: 질문이 많은 개념}
                coreQuestions:
                """);
        for (int i = 1; i <= count; i++) {
            yaml.append("  - {key: q").append(i).append(", text: ").append(i).append("번째 질문}\n");
        }
        yaml.append("questions:\n");
        for (int i = 1; i <= count; i++) {
            yaml.append("""
                      - key: p%d
                        concept: core
                        coreQuestion: q%d
                        type: multiple_choice
                        status: reviewed
                        difficulty: 1
                        body: %d번째 질문의 문제
                        choices: [맞는 답, 틀린 답]
                        answer: 1
                        explanation: 해설
                    """.formatted(i, i, i));
        }
        return yaml.toString();
    }

    /** 핵심 질문 count개와 질문마다 문제 둘(p1a는 배운 날, p1b는 적용)이 든 문제 파일. 포인트가 있고 빈칸 문장은 없다 */
    private static String applyQuestions(int count) {
        StringBuilder yaml = new StringBuilder("""
                subject: {key: dev, name: 개발자 면접}
                lesson: {key: apply, title: 적용 문제가 있는 레슨, unit: 시험, order: 2}
                concepts:
                  - {key: core, name: 적용 문제가 있는 개념}
                coreQuestions:
                """);
        for (int i = 1; i <= count; i++) {
            yaml.append("  - {key: q%d, text: %d번째 질문, answer: 모범 답, points: [포인트예요]}\n".formatted(i, i));
        }
        yaml.append("questions:\n");
        for (int i = 1; i <= count; i++) {
            for (String suffix : new String[] {"a", "b"}) {
                yaml.append("""
                          - key: p%d%s
                            concept: core
                            coreQuestion: q%d
                            type: multiple_choice
                            status: reviewed
                            difficulty: 1
                            body: %d번째 질문의 문제 %s
                            choices: [맞는 답, 틀린 답]
                            answer: 1
                            explanation: 해설
                        """.formatted(i, suffix, i, i, suffix));
            }
        }
        return yaml.toString();
    }

    private void nextDays(int days) {
        clock.advance(Duration.ofDays(days));
    }

    private JsonNode today() throws Exception {
        return getJson("/api/me/reviews/today");
    }

    private JsonNode applications() throws Exception {
        return getJson("/api/me/reviews/applications");
    }

    /** 오늘 복습할 질문이 하나일 때 그 질문 */
    private JsonNode only() throws Exception {
        JsonNode items = today().get("items");
        assertThat(items).hasSize(1);
        return items.get(0);
    }

    private void answerProblem(String questionKey, String selected, String mode) throws Exception {
        body(submitProblem(version(questionKey), selected, mode));
    }

    /** 오늘 복습에 나온 그 질문의 문제에 답한다. 포인트가 없는 질문만 문제로 나온다 */
    private void reviewProblem(String coreKey, String selected) throws Exception {
        for (JsonNode item : today().get("items")) {
            if (item.get("anchor").asText().equals(coreKey)) {
                assertThat(item.get("kind").asText()).isEqualTo("PROBLEM");
                body(submitProblem(item.get("problem").get("questionVersionId").asLong(), selected, "REVIEW"));
                return;
            }
        }
        throw new AssertionError("오늘 복습에 없는 질문이다: " + coreKey);
    }

    private ResultActions submitProblem(long versionId, String selected, String mode) throws Exception {
        String body = """
                {"clientSubmissionId": "%s", "questionVersionId": %d, "selected": "%s", "mode": "%s"}
                """.formatted(UUID.randomUUID(), versionId, selected, mode);
        return mvc.perform(post("/api/submissions").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions explain(String coreKey, String answer) throws Exception {
        return explain(UUID.randomUUID(), coreKey, answer);
    }

    private ResultActions explain(UUID clientId, String coreKey, String answer) throws Exception {
        String body = json.writeValueAsString(Map.of(
                "clientSubmissionId", clientId, "coreQuestionId", coreQuestionId(coreKey), "answer", answer));
        return postExplanation(body);
    }

    /** 빈칸에 적은 답. inputs는 줄마다 빈칸에 적은 말, hints는 줄마다 본 힌트 단계 */
    private ResultActions blanks(String coreKey, String inputs, String hints) throws Exception {
        String body = """
                {"clientSubmissionId": "%s", "coreQuestionId": %d, "blankInputs": %s, "blankHints": %s}
                """.formatted(UUID.randomUUID(), coreQuestionId(coreKey), inputs, hints);
        return postExplanation(body);
    }

    private ResultActions selfCheck(String coreKey, String checks) throws Exception {
        String body = """
                {"clientSubmissionId": "%s", "coreQuestionId": %d, "selfChecks": %s}
                """.formatted(UUID.randomUUID(), coreQuestionId(coreKey), checks);
        return postExplanation(body);
    }

    private ResultActions postExplanation(String body) throws Exception {
        return mvc.perform(post("/api/me/reviews/explanations").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions choosePace(int lessons) throws Exception {
        return mvc.perform(put("/api/me/pace").header("X-Dev-User-Id", userId).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("lessons", lessons))));
    }

    private JsonNode body(ResultActions result) throws Exception {
        String content = result.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        return json.readTree(content);
    }

    private JsonNode getJson(String url) throws Exception {
        return body(mvc.perform(get(url).header("X-Dev-User-Id", userId)));
    }

    /** 문제 키가 "주제/레슨/문제"가 아니면 이 테스트의 레슨(dev/review)의 문제로 본다 */
    private long version(String questionKey) {
        String key = questionKey.contains("/") ? questionKey : "dev/review/" + questionKey;
        return jdbc.queryForObject("select current_version_id from question where external_key = ?", Long.class, key);
    }

    private long coreQuestionId(String coreKey) {
        return jdbc.queryForObject("select id from core_question where external_key = ?", Long.class,
                "dev/review/" + coreKey);
    }

    private Map<String, Object> progress(String coreKey) {
        return jdbc.queryForMap("""
                select stage, best_stage, misses, learned_on, due_date, graduated_at
                from core_question_progress where user_id = ? and core_question_id = ?
                """, userId, coreQuestionId(coreKey));
    }

    private static java.sql.Date date(LocalDate date) {
        return java.sql.Date.valueOf(date);
    }

    private int count(String table) {
        return jdbc.queryForObject("select count(*) from " + table, Integer.class);
    }
}

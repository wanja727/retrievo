package app.retrievo.learning;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자가 둘러보는 콘텐츠 전체 (/admin/content). 레슨마다 핵심 질문과 문제를 모두 준다.
 * 학습자의 화면은 배운 것과 요금제 범위만 주지만, 여기서는 운영자의 학습 진행과 상관없이 모두 준다:
 * 꺼진 질문, 숨긴 문제, 복습에만 쓰는 문제, 정답과 해설까지. 의견이 들어온 문제를 그 자리에서 열어 보려면 다 보여야 한다.
 * 읽기만 한다
 */
@Service
@Transactional(readOnly = true)
class ContentPreview {

    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {
    };

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    ContentPreview(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /**
     * key는 "주제/레슨", slug는 레슨 부분만 (레슨 화면의 주소). hasBody: 레슨 본문(steps)을 가져왔는지.
     * concepts: 문제 파일의 concepts에 적은 개념의 이름
     */
    record LessonContent(long id, String key, String slug, String unit, String title, boolean hasBody,
            List<String> concepts, List<CoreContent> coreQuestions, List<ProblemContent> problems) {
    }

    /** key는 "주제/레슨/q1", anchor는 q1 (레슨 본문의 구역 id). answer, points, blanks는 적지 않았으면 null */
    record CoreContent(long id, String key, String anchor, String text, String answer, List<String> points,
            List<String> blanks, boolean active) {
    }

    /**
     * 문제의 지금 버전. coreQuestionKey: 이 문제가 나온 핵심 질문(없으면 null).
     * lessonDay: 배운 날에 푸는 문제인지 (아니면 복습에만 낸다). status: DRAFT, REVIEWED, HIDDEN.
     * concept: 개념의 이름. difficulty: 1~3. versionNo: 내용을 고친 횟수 + 1
     */
    record ProblemContent(long questionVersionId, long conceptId, String key, String coreQuestionKey, String type,
            String purpose, String status, boolean lessonDay, String concept, int difficulty, int versionNo,
            String body, String code, List<String> choices,
            String answer, String explanation, String sourceUrl, List<String> checklist) {
    }

    List<LessonContent> lessons() {
        Map<Long, List<CoreContent>> cores = new LinkedHashMap<>();
        jdbc.sql("""
                        select id, lesson_id, external_key, text, answer, points, blanks, active
                        from core_question order by lesson_id, sort_order, id
                        """)
                .query((rs, n) -> {
                    String key = rs.getString("external_key");
                    cores.computeIfAbsent(rs.getLong("lesson_id"), id -> new ArrayList<>()).add(new CoreContent(
                            rs.getLong("id"), key, key.substring(key.lastIndexOf('/') + 1), rs.getString("text"),
                            rs.getString("answer"), list(rs.getString("points")), list(rs.getString("blanks")),
                            rs.getBoolean("active")));
                    return null;
                })
                .list();
        Map<Long, List<ProblemContent>> problems = new LinkedHashMap<>();
        jdbc.sql("""
                        select q.lesson_id, qv.id, q.concept_id, q.external_key, c.external_key as core_key, qv.type,
                               q.purpose, q.status, q.lesson_day, k.name as concept, qv.difficulty, qv.version_no,
                               qv.body, qv.code, qv.choices, qv.answer,
                               qv.explanation, qv.source_url, qv.checklist
                        from question q
                        join question_version qv on qv.id = q.current_version_id
                        join concept k on k.id = q.concept_id
                        left join core_question c on c.id = q.core_question_id
                        order by q.lesson_id, q.sort_order, q.id
                        """)
                .query((rs, n) -> {
                    problems.computeIfAbsent(rs.getLong("lesson_id"), id -> new ArrayList<>()).add(new ProblemContent(
                            rs.getLong("id"), rs.getLong("concept_id"), rs.getString("external_key"),
                            rs.getString("core_key"), rs.getString("type"), rs.getString("purpose"),
                            rs.getString("status"), rs.getBoolean("lesson_day"), rs.getString("concept"),
                            rs.getInt("difficulty"), rs.getInt("version_no"), rs.getString("body"),
                            rs.getString("code"), list(rs.getString("choices")), rs.getString("answer"),
                            rs.getString("explanation"), rs.getString("source_url"), list(rs.getString("checklist"))));
                    return null;
                })
                .list();
        Map<Long, List<String>> concepts = new LinkedHashMap<>();
        jdbc.sql("select lesson_id, name from concept order by lesson_id, id")
                .query((rs, n) -> concepts.computeIfAbsent(rs.getLong("lesson_id"), id -> new ArrayList<>())
                        .add(rs.getString("name")))
                .list();
        return jdbc.sql("""
                        select l.id, l.external_key, u.title as unit, l.title, l.body is not null as has_body
                        from lesson l join unit u on u.id = l.unit_id
                        order by u.sort_order, l.sort_order, l.id
                        """)
                .query((rs, n) -> {
                    long id = rs.getLong("id");
                    String key = rs.getString("external_key");
                    return new LessonContent(id, key, key.substring(key.indexOf('/') + 1), rs.getString("unit"),
                            rs.getString("title"), rs.getBoolean("has_body"), concepts.getOrDefault(id, List.of()),
                            cores.getOrDefault(id, List.of()),
                            problems.getOrDefault(id, List.of()));
                })
                .list();
    }

    private List<String> list(String raw) {
        if (raw == null) {
            return null;
        }
        try {
            return json.readValue(raw, STRING_LIST);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("콘텐츠의 JSON을 읽을 수 없다: " + raw, e);
        }
    }
}

package app.retrievo.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.retrievo.content.file.ContentValidationException;
import app.retrievo.support.IntegrationTest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;

class ContentImporterTest extends IntegrationTest {

    private static final String SOURCE = "n-plus-1.yaml";

    @Autowired
    ContentImporter importer;

    @Autowired
    LessonQueryService lessonQuery;

    @Test
    void 가져오면_주제_단원_레슨_개념_문제가_생긴다() throws IOException {
        ImportReport report = importer.importYaml(SOURCE, fixture());

        assertThat(report.created()).isEqualTo(4);
        assertThat(count("subject")).isEqualTo(1);
        assertThat(count("unit")).isEqualTo(1);
        assertThat(count("lesson")).isEqualTo(1);
        assertThat(count("concept")).isEqualTo(2);
        assertThat(count("question_version")).isEqualTo(4);

        // 키는 주제/레슨/문제로 이어 붙인다. 용도는 형태에서 정해진다
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select external_key, purpose, status from question order by sort_order");
        assertThat(rows).extracting(r -> r.get("external_key")).containsExactly(
                "dev/n-plus-1/lazy-loop-count", "dev/n-plus-1/lazy-loop-ox",
                "dev/n-plus-1/fetch-join-predict", "dev/n-plus-1/fetch-join-explain");
        assertThat(rows).extracting(r -> r.get("purpose")).containsExactly(
                "JUDGMENT", "JUDGMENT", "JUDGMENT", "PRACTICE");
    }

    @Test
    void 핵심_질문을_가져와_문제와_잇고_고친_포인트는_덮어쓰고_빠진_질문은_끈다() throws IOException {
        String review = new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8);
        importer.importYaml("review.yaml", review);

        List<Map<String, Object>> cores = jdbc.queryForList(
                "select external_key, sort_order, text, answer, points::text as points, blanks::text as blanks,"
                        + " active from core_question"
                        + " order by sort_order");
        assertThat(cores).extracting(r -> r.get("external_key"))
                .containsExactly("dev/review/q1", "dev/review/q2", "dev/review/q3");
        assertThat(cores.get(0)).containsEntry("text", "첫째 질문은 무엇인가요?")
                .containsEntry("answer", "첫째 질문의 모범 답이에요.");
        assertThat((String) cores.get(0).get("points")).contains("첫째 질문의 첫 포인트예요", "첫째 질문의 둘째 포인트예요");
        assertThat((String) cores.get(0).get("blanks")).contains("첫째 질문의 {첫|처음} 줄이에요 (풀이예요)");
        // 빈칸 문장은 선택이다
        assertThat(cores.get(1)).containsEntry("blanks", null);
        // 포인트를 아직 적지 않은 질문
        assertThat(cores.get(2)).containsEntry("answer", null).containsEntry("points", null);

        // 문제는 자기 핵심 질문을 가리키고, 질문 전체를 아우르는 문제(all)는 가리키지 않는다
        assertThat(coreKeyOf("dev/review/a2")).isEqualTo("dev/review/q1");
        assertThat(coreKeyOf("dev/review/b1")).isEqualTo("dev/review/q2");
        assertThat(coreKeyOf("dev/review/all1")).isNull();

        // 포인트를 고치고 q3과 그 문제를 뺀 파일을 다시 가져온다
        String edited = review
                .replace("      - 둘째 질문의 포인트예요", "      - 고친 포인트예요")
                .replace("  - key: q3\n    text: 셋째 질문은 무엇인가요?\n", "");
        edited = edited.substring(0, edited.indexOf("  - key: c1")) + edited.substring(edited.indexOf("  - key: all1"));
        importer.importYaml("review.yaml", edited);

        assertThat(count("core_question")).isEqualTo(3);
        assertThat(jdbc.queryForObject(
                "select points::text from core_question where external_key = 'dev/review/q2'", String.class))
                .contains("고친 포인트예요");
        assertThat(jdbc.queryForObject(
                "select active from core_question where external_key = 'dev/review/q3'", Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject(
                "select active from core_question where external_key = 'dev/review/q1'", Boolean.class)).isTrue();
    }

    private String coreKeyOf(String questionKey) {
        return jdbc.queryForObject("""
                select c.external_key from question q left join core_question c on c.id = q.core_question_id
                where q.external_key = ?
                """, String.class, questionKey);
    }

    @Test
    void 같은_파일을_다시_가져오면_아무것도_바뀌지_않는다() throws IOException {
        importer.importYaml(SOURCE, fixture());
        ImportReport again = importer.importYaml(SOURCE, fixture());

        assertThat(again.created()).isZero();
        assertThat(again.newVersions()).isZero();
        assertThat(again.unchanged()).isEqualTo(4);
        assertThat(count("question")).isEqualTo(4);
        assertThat(count("question_version")).isEqualTo(4);
    }

    @Test
    void 문제_내용이_바뀌면_새_버전이_생기고_이전_버전은_남는다() throws IOException {
        importer.importYaml(SOURCE, fixture());
        long v1 = currentVersionId("dev/n-plus-1/lazy-loop-ox");

        String edited = fixture().replace(
                "FetchType.EAGER로 바꾸면 N+1 문제가 사라진다.",
                "연관관계를 FetchType.EAGER로 바꾸면 N+1 문제가 사라진다.");
        ImportReport report = importer.importYaml(SOURCE, edited);

        assertThat(report.newVersions()).isEqualTo(1);
        assertThat(report.unchanged()).isEqualTo(3);
        long v2 = currentVersionId("dev/n-plus-1/lazy-loop-ox");
        assertThat(v2).isNotEqualTo(v1);
        assertThat(jdbc.queryForList(
                "select version_no from question_version where question_id = "
                        + "(select id from question where external_key = 'dev/n-plus-1/lazy-loop-ox') "
                        + "order by version_no", Integer.class))
                .containsExactly(1, 2);
        assertThat(jdbc.queryForObject("select body from question_version where id = ?", String.class, v1))
                .isEqualTo("FetchType.EAGER로 바꾸면 N+1 문제가 사라진다.");
    }

    @Test
    void 검수_상태만_바뀌면_새_버전을_만들지_않는다() throws IOException {
        importer.importYaml(SOURCE, fixture().replaceFirst("status: reviewed", "status: draft"));
        ImportReport report = importer.importYaml(SOURCE, fixture());

        assertThat(report.newVersions()).isZero();
        assertThat(jdbc.queryForObject(
                "select status from question where external_key = 'dev/n-plus-1/lazy-loop-count'", String.class))
                .isEqualTo("REVIEWED");
    }

    @Test
    void 파일에서_빠진_문제는_지우지_않고_숨긴다() throws IOException {
        importer.importYaml(SOURCE, fixture());

        String withoutOx = fixture().replaceAll("(?s)  - key: lazy-loop-ox.*?(?=  - key: fetch-join-predict)", "");
        ImportReport report = importer.importYaml(SOURCE, withoutOx);

        assertThat(report.hidden()).isEqualTo(1);
        assertThat(count("question")).isEqualTo(4);
        assertThat(jdbc.queryForObject(
                "select status from question where external_key = 'dev/n-plus-1/lazy-loop-ox'", String.class))
                .isEqualTo("HIDDEN");
    }

    @Test
    void 형식이_틀리면_아무것도_넣지_않고_이유를_한번에_모두_알려준다() throws IOException {
        String broken = fixture()
                .replace("    answer: 4\n", "    answer: 5\n")
                .replace("    concept: fetch-join\n    type: code_predict", "    concept: no-such\n    type: code_predict");

        assertThatThrownBy(() -> importer.importYaml(SOURCE, broken))
                .isInstanceOfSatisfying(ContentValidationException.class, e -> assertThat(e.getErrors())
                        .anyMatch(m -> m.contains("lazy-loop-count") && m.contains("answer는 보기 번호(1~4)"))
                        .anyMatch(m -> m.contains("fetch-join-predict") && m.contains("concept 'no-such'")));
        assertThat(count("question")).isZero();
    }

    @Test
    void 모르는_항목이_있으면_오타로_보고_거부한다() throws IOException {
        String typo = fixture().replace("    explanation: 팀 목록", "    explaination: 팀 목록");

        assertThatThrownBy(() -> importer.importYaml(SOURCE, typo))
                .isInstanceOfSatisfying(ContentValidationException.class,
                        e -> assertThat(e.getErrors()).anyMatch(m -> m.contains("explaination")));
    }

    @Test
    void 지연_확인에_쓸_판정_문제가_모자란_개념은_경고한다() throws IOException {
        ImportReport report = importer.importYaml(SOURCE, fixture());

        // fetch-join 개념은 판정 문제가 1개(코드 예측)뿐이다. 서술형은 판정 문제가 아니다
        assertThat(report.warnings()).anyMatch(w -> w.contains("'fetch-join'") && w.contains("1개"));
        assertThat(report.warnings()).noneMatch(w -> w.contains("'lazy-loop'"));
    }

    private String fixture() throws IOException {
        return new ClassPathResource("content/n-plus-1.yaml").getContentAsString(StandardCharsets.UTF_8);
    }

    private int count(String table) {
        return jdbc.queryForObject("select count(*) from " + table, Integer.class);
    }

    private long currentVersionId(String key) {
        return jdbc.queryForObject("select current_version_id from question where external_key = ?", Long.class, key);
    }

    @Test
    void 파일이_없어진_레슨은_거둬서_목록에서_빠지고_파일이_돌아오면_다시_보인다() throws IOException {
        String review = new ClassPathResource("content/review.yaml").getContentAsString(StandardCharsets.UTF_8);
        String kept = importer.importYaml(SOURCE, fixture()).lessonKey();
        importer.importYaml("review.yaml", review);
        assertThat(lessonQuery.list()).extracting(LessonQueryService.LessonSummary::key)
                .containsExactlyInAnyOrder("n-plus-1", "review");

        // review.yaml이 없어진 채로 모든 파일을 가져온 것과 같다
        assertThat(importer.retireLessonsWithoutFile(Set.of(kept))).containsExactly("dev/review");

        assertThat(lessonQuery.list()).extracting(LessonQueryService.LessonSummary::key).containsExactly("n-plus-1");
        // 줄은 남는다. 문제는 숨기고 핵심 질문은 끈다
        assertThat(count("lesson")).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from question where external_key like 'dev/review/%'"
                + " and status <> 'HIDDEN'", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from core_question where external_key like 'dev/review/%'"
                + " and active", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from question where external_key like 'dev/n-plus-1/%'"
                + " and status <> 'HIDDEN'", Integer.class)).isEqualTo(4);
        // 남은 레슨이 과정 안에서 앞 순서를 지킨다
        assertThat(jdbc.queryForObject("select r.rank_in_unit from lesson_rank r join lesson l on l.id = r.lesson_id"
                + " where l.external_key = 'dev/n-plus-1'", Integer.class)).isEqualTo(1);
        // 이미 거둔 레슨은 다시 세지 않는다
        assertThat(importer.retireLessonsWithoutFile(Set.of(kept))).isEmpty();

        importer.importYaml("review.yaml", review);
        assertThat(lessonQuery.list()).extracting(LessonQueryService.LessonSummary::key)
                .containsExactlyInAnyOrder("n-plus-1", "review");
        assertThat(jdbc.queryForObject("select count(*) from core_question where external_key like 'dev/review/%'"
                + " and active", Integer.class)).isPositive();
    }
}

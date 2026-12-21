package app.retrievo.feedback;

import app.retrievo.common.ServiceDates;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * 학습자가 레슨 본문과 문제에 남긴 의견, 레슨과 상관없이 보낸 의견 (feedback).
 *
 * <p>화면은 보고 있던 것의 번호(문제 버전, 핵심 질문)나 레슨 키만 보낸다. 고칠 곳을 가리키는 키(주제/레슨/문제)와
 * 그때의 글은 여기서 찾아 함께 남긴다: 화면이 보낸 키를 믿지 않고, 나중에 문제를 고쳐도 무엇을 보고 쓴 의견인지 남는다.
 * 쌓인 의견은 운영 화면(/admin/feedback)에서 작업 요청으로 꺼낸다 (docs/ops-records.md).
 */
@Repository
public class Feedbacks {

    /** 한 사람이 하루(서비스 날짜)에 보낼 수 있는 의견 수. 실수나 장난으로 표가 불어나지 않게 한다 */
    static final int DAILY_LIMIT = 30;

    static final int MAX_MESSAGE_LENGTH = 2000;

    /** 의견을 보낸 사람에게 보여 줄 답의 길이 */
    public static final int MAX_REPLY_LENGTH = 500;

    /** 처리하며 바꾼 문장. 한 의견에 몇 곳까지, 한 문장은 몇 자까지 */
    static final int MAX_CHANGES = 20;
    static final int MAX_CHANGE_LENGTH = 2000;

    /** 화면이 함께 보내는 그때의 상황. 항목 수와 길이를 넘는 것은 잘라 낸다 */
    static final int MAX_CONTEXT_ENTRIES = 12;
    static final int MAX_CONTEXT_KEY_LENGTH = 40;
    static final int MAX_CONTEXT_VALUE_LENGTH = 2000;

    /** 운영 화면의 한 페이지에 보이는 의견 수 */
    public static final int PAGE_SIZE = 30;

    /** 한 번에 받을 수 있는 가장 많은 수. 처리 전 의견을 작업 요청으로 한꺼번에 복사할 때 쓴다 */
    public static final int MAX_PAGE_SIZE = 300;

    /** 보낸 사람이 다시 보는 자기 의견의 수. 새 것부터다 */
    static final int MINE_LIMIT = 100;

    private static final Pattern KEY = Pattern.compile("[a-z0-9][a-z0-9-]{0,99}");
    private static final TypeReference<LinkedHashMap<String, String>> CONTEXT_TYPE = new TypeReference<>() {
    };
    private static final TypeReference<List<Change>> CHANGES_TYPE = new TypeReference<>() {
    };

    private final JdbcClient jdbc;
    private final Clock clock;
    private final ObjectMapper json;

    Feedbacks(JdbcClient jdbc, Clock clock, ObjectMapper json) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.json = json;
    }

    /** 의견을 적은 자리. APP은 레슨이나 문제와 상관없이 "나 > 의견 보내기"에서 적은 것이다 */
    public enum Surface { LESSON, LESSON_QUIZ, PROBLEM, BLANKS, EXPLAIN, CARD, APP }

    /** 학습자가 고른 갈래. 뒤의 셋은 APP에서만 고른다 */
    public enum Category {
        WRONG, UNCLEAR, GRADING, SCREEN, OTHER, SERVICE, LESSON_REQUEST, INTERVIEW;

        boolean forApp() {
            return this == SERVICE || this == LESSON_REQUEST || this == INTERVIEW;
        }
    }

    public enum Status { OPEN, DONE, DISMISSED }

    /**
     * 새 의견. 가리키는 것은 셋 가운데 하나다: 문제 버전, 핵심 질문, 레슨의 구역(lessonKey와 section).
     * 문제 버전이나 핵심 질문을 가리키면 lessonKey는 쓰지 않는다. surface가 APP이면 아무것도 가리키지 않는다
     */
    public record NewFeedback(
            Surface surface,
            Category category,
            String message,
            Long questionVersionId,
            Long coreQuestionId,
            String lessonKey,
            String section,
            Map<String, String> context) {
    }

    /** 의견이 가리키는 곳. 화면이 보낸 번호에서 찾은 값이다 */
    private record Target(String lessonKey, String section, String questionKey, String coreQuestionKey,
            Long questionVersionId, String text) {
    }

    /** 운영 화면에 보이는 의견 한 건. 누가 썼는지는 담지 않는다: 고치는 데 필요하지 않다 */
    public record Row(
            long id,
            Instant createdAt,
            Surface surface,
            Category category,
            String lessonKey,
            String lessonTitle,
            String section,
            String questionKey,
            String coreQuestionKey,
            String targetText,
            String message,
            Map<String, String> context,
            Status status,
            Instant resolvedAt,
            String reply,
            List<Change> changes) {
    }

    /** 의견을 처리하며 바꾼 문장 하나. where는 어디인지 적는 짧은 이름이고 없어도 된다 (예: "빈칸 1") */
    public record Change(String where, String before, String after) {
    }

    /** 보낸 사람에게 보이는 자기 의견 한 건. 고칠 곳의 키 같은 운영의 정보는 담지 않는다 */
    public record Mine(
            long id,
            Instant createdAt,
            Surface surface,
            Category category,
            String lessonKey,
            String lessonTitle,
            String section,
            String targetText,
            String message,
            Status status,
            Instant resolvedAt,
            String reply) {
    }

    @Transactional
    public long add(long userId, NewFeedback feedback) {
        String message = feedback.message() == null ? "" : feedback.message().strip();
        if (message.isEmpty() || message.length() > MAX_MESSAGE_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "의견은 1자부터 %d자까지 적을 수 있어요".formatted(MAX_MESSAGE_LENGTH));
        }
        Category category = feedback.category() == null ? Category.OTHER : feedback.category();
        if (category.forApp() != (feedback.surface() == Surface.APP)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "이 자리에서 고를 수 없는 갈래다");
        }
        var today = ServiceDates.today(clock);
        int sent = jdbc.sql("select count(*) from feedback where user_id = ? and service_date = ?")
                .params(userId, today)
                .query(Integer.class)
                .single();
        if (sent >= DAILY_LIMIT) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "오늘 보낼 수 있는 의견을 모두 보냈어요");
        }
        Target target = resolve(feedback);
        return jdbc.sql("""
                        insert into feedback (user_id, surface, category, lesson_key, section, question_key,
                            core_question_key, question_version_id, target_text, message, context, service_date, created_at)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?)
                        returning id
                        """)
                .params(userId, feedback.surface().name(), category.name(),
                        target.lessonKey(), target.section(), target.questionKey(), target.coreQuestionKey(),
                        target.questionVersionId(), target.text(), message, contextJson(feedback.context()),
                        today, Timestamp.from(clock.instant()))
                .query(Long.class)
                .single();
    }

    private Target resolve(NewFeedback feedback) {
        if (feedback.surface() == Surface.APP) {
            return new Target(null, null, null, null, null, null);
        }
        if (feedback.questionVersionId() != null) {
            return jdbc.sql("""
                            select l.external_key as lesson_key, q.external_key as question_key, v.id, v.body,
                                   (select cq.external_key from core_question cq where cq.id = q.core_question_id) as core_key
                            from question_version v
                            join question q on q.id = v.question_id
                            join lesson l on l.id = q.lesson_id
                            where v.id = ?
                            """)
                    .param(feedback.questionVersionId())
                    .query((rs, n) -> new Target(rs.getString("lesson_key"), anchor(rs.getString("core_key")),
                            rs.getString("question_key"), rs.getString("core_key"), rs.getLong("id"),
                            rs.getString("body")))
                    .optional()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "없는 문제다"));
        }
        if (feedback.coreQuestionId() != null) {
            return jdbc.sql("""
                            select l.external_key as lesson_key, c.external_key as core_key, c.text
                            from core_question c join lesson l on l.id = c.lesson_id
                            where c.id = ?
                            """)
                    .param(feedback.coreQuestionId())
                    .query((rs, n) -> new Target(rs.getString("lesson_key"), anchor(rs.getString("core_key")),
                            null, rs.getString("core_key"), null, rs.getString("text")))
                    .optional()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "없는 질문이다"));
        }
        String slug = feedback.lessonKey();
        if (slug == null || !KEY.matcher(slug).matches()
                || (feedback.section() != null && !KEY.matcher(feedback.section()).matches())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "의견을 남길 곳을 알 수 없다");
        }
        // 레슨 키는 "주제/레슨"이다 (ContentImporter). 본문은 프런트가 그려서, 앱에 아직 가져오지 않은 레슨일 수도 있다
        Optional<Target> lesson = jdbc.sql("""
                        select external_key, title from lesson
                        where substring(external_key from position('/' in external_key) + 1) = ?
                        order by id limit 1
                        """)
                .param(slug)
                .query((rs, n) -> new Target(rs.getString("external_key"), feedback.section(), null, null, null,
                        rs.getString("title")))
                .optional();
        return lesson.orElseGet(() -> new Target(slug, feedback.section(), null, null, null, slug));
    }

    /** 핵심 질문의 키(주제/레슨/질문)에서 레슨 페이지의 구역 id. 질문 키가 구역 id와 같다 */
    private static String anchor(String coreQuestionKey) {
        return coreQuestionKey == null ? null : coreQuestionKey.substring(coreQuestionKey.lastIndexOf('/') + 1);
    }

    private String contextJson(Map<String, String> context) {
        Map<String, String> kept = new LinkedHashMap<>();
        if (context != null) {
            for (var entry : context.entrySet()) {
                if (kept.size() >= MAX_CONTEXT_ENTRIES) {
                    break;
                }
                String key = entry.getKey();
                String value = entry.getValue();
                if (key == null || key.isBlank() || value == null || value.isBlank()) {
                    continue;
                }
                kept.put(cut(key.strip(), MAX_CONTEXT_KEY_LENGTH), cut(value.strip(), MAX_CONTEXT_VALUE_LENGTH));
            }
        }
        try {
            return json.writeValueAsString(kept);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String cut(String text, int length) {
        return text.length() <= length ? text : text.substring(0, length);
    }

    /** 운영 화면의 목록에서 고르는 상태. CLOSED는 처리한 것(반영함과 반영하지 않음) */
    public enum StatusFilter { OPEN, CLOSED, ALL }

    /**
     * 운영 화면의 한 페이지. total은 지금 거른 조건의 전체 수, open과 closed는 상태와 상관없이 같은 갈래 안의 수다
     * (화면의 탭에 적는다). page는 1부터 센다
     */
    public record Page(List<Row> rows, int total, int open, int closed, int page, int pageSize) {
    }

    /** 아직 보지 않은 의견을 먼저, 그 안에서는 새 것부터. category가 null이면 모든 갈래다 */
    public Page page(StatusFilter status, Category category, int page, int pageSize) {
        String inCategory = category == null ? "true" : "f.category = :category";
        String inStatus = switch (status) {
            case OPEN -> "f.status = 'OPEN'";
            case CLOSED -> "f.status <> 'OPEN'";
            case ALL -> "true";
        };
        var counts = jdbc.sql("""
                        select count(*) filter (where f.status = 'OPEN') as open,
                               count(*) filter (where f.status <> 'OPEN') as closed
                        from feedback f where %s
                        """.formatted(inCategory));
        var rows = jdbc.sql("""
                        select f.*, l.title as lesson_title
                        from feedback f left join lesson l on l.external_key = f.lesson_key
                        where %s and %s
                        order by (f.status = 'OPEN') desc, f.created_at desc, f.id desc
                        limit :limit offset :offset
                        """.formatted(inCategory, inStatus))
                .param("limit", pageSize)
                .param("offset", (long) (page - 1) * pageSize);
        if (category != null) {
            counts = counts.param("category", category.name());
            rows = rows.param("category", category.name());
        }
        int[] open = new int[1];
        int[] closed = new int[1];
        counts.query(rs -> {
            open[0] = rs.getInt("open");
            closed[0] = rs.getInt("closed");
        });
        int total = switch (status) {
            case OPEN -> open[0];
            case CLOSED -> closed[0];
            case ALL -> open[0] + closed[0];
        };
        return new Page(rows.query(this::row).list(), total, open[0], closed[0], page, pageSize);
    }

    /** 이 사용자가 보낸 의견. 새 것부터 */
    public List<Mine> mine(long userId) {
        return jdbc.sql("""
                        select f.*, l.title as lesson_title
                        from feedback f left join lesson l on l.external_key = f.lesson_key
                        where f.user_id = ?
                        order by f.created_at desc, f.id desc
                        limit ?
                        """)
                .params(userId, MINE_LIMIT)
                .query((rs, n) -> new Mine(rs.getLong("id"), rs.getTimestamp("created_at").toInstant(),
                        Surface.valueOf(rs.getString("surface")), Category.valueOf(rs.getString("category")),
                        rs.getString("lesson_key"),
                        rs.getString("lesson_title"), rs.getString("section"), rs.getString("target_text"),
                        rs.getString("message"), Status.valueOf(rs.getString("status")),
                        instant(rs.getTimestamp("resolved_at")), rs.getString("reply")))
                .list();
    }

    /**
     * 의견의 상태를 바꾸고 보낸 사람에게 보여 줄 답을 단다. 답은 없어도 된다(빈 글은 없는 것이다). 운영 화면이 쓴다.
     * 바꾼 문장은 그대로 둔다(답만 고칠 때 지워지지 않게). 다시 열면(OPEN) 답과 바꾼 문장을 모두 지운다. 없는 의견이면 false
     */
    @Transactional
    public boolean mark(long id, Status status, String reply) {
        String text = replyText(status, reply);
        return jdbc.sql("""
                        update feedback set status = ?, resolved_at = ?, reply = ?,
                            changes = case when ? then null else changes end
                        where id = ?
                        """)
                .params(status.name(), resolvedAt(status), text, status == Status.OPEN, id)
                .update() > 0;
    }

    /** 의견 하나의 처리 결과. reply와 changes는 없어도 된다. 보낸 값으로 덮어쓴다 */
    public record Result(long id, Status status, String reply, List<Change> changes) {
    }

    /** 여러 의견을 한 번에 처리한다. 없는 의견이 하나라도 있으면 모두 되돌린다 */
    @Transactional
    public void markAll(List<Result> results) {
        for (Result result : results) {
            String changes = changesJson(result.status(), result.changes());
            int updated = jdbc.sql("update feedback set status = ?, resolved_at = ?, reply = ?, changes = ?::jsonb where id = ?")
                    .params(result.status().name(), resolvedAt(result.status()), replyText(result.status(), result.reply()),
                            changes, result.id())
                    .update();
            if (updated == 0) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "없는 의견이다: " + result.id());
            }
        }
    }

    private Timestamp resolvedAt(Status status) {
        return status == Status.OPEN ? null : Timestamp.from(clock.instant());
    }

    private static String replyText(Status status, String reply) {
        String text = status == Status.OPEN || reply == null || reply.isBlank() ? null : reply.strip();
        if (text != null && text.length() > MAX_REPLY_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "답은 %d자까지 적을 수 있다".formatted(MAX_REPLY_LENGTH));
        }
        return text;
    }

    /** 처리 전(OPEN)이거나 비어 있으면 null. 전과 후가 없거나 너무 길면 받지 않는다 */
    private String changesJson(Status status, List<Change> changes) {
        if (status == Status.OPEN || changes == null || changes.isEmpty()) {
            return null;
        }
        if (changes.size() > MAX_CHANGES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "바꾼 문장은 %d곳까지다".formatted(MAX_CHANGES));
        }
        List<Change> kept = new java.util.ArrayList<>();
        for (Change change : changes) {
            if (change == null || change.before() == null || change.after() == null
                    || change.before().length() > MAX_CHANGE_LENGTH || change.after().length() > MAX_CHANGE_LENGTH
                    || (change.where() != null && change.where().length() > 100)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "바꾼 문장에는 before와 after가 있어야 하고 %d자까지다".formatted(MAX_CHANGE_LENGTH));
            }
            String where = change.where() == null || change.where().isBlank() ? null : change.where().strip();
            kept.add(new Change(where, change.before().strip(), change.after().strip()));
        }
        try {
            return json.writeValueAsString(kept);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    void deleteOf(long userId) {
        jdbc.sql("delete from feedback where user_id = ?").param(userId).update();
    }

    private Row row(ResultSet rs, int n) throws SQLException {
        Map<String, String> context;
        List<Change> changes;
        try {
            context = json.readValue(rs.getString("context"), CONTEXT_TYPE);
            String changed = rs.getString("changes");
            changes = changed == null ? null : json.readValue(changed, CHANGES_TYPE);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        return new Row(rs.getLong("id"), rs.getTimestamp("created_at").toInstant(),
                Surface.valueOf(rs.getString("surface")), Category.valueOf(rs.getString("category")),
                rs.getString("lesson_key"), rs.getString("lesson_title"), rs.getString("section"),
                rs.getString("question_key"), rs.getString("core_question_key"), rs.getString("target_text"),
                rs.getString("message"), context, Status.valueOf(rs.getString("status")),
                instant(rs.getTimestamp("resolved_at")), rs.getString("reply"), changes);
    }

    private static Instant instant(Timestamp at) {
        return at == null ? null : at.toInstant();
    }
}

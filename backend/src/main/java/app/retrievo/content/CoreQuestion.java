package app.retrievo.content;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * 레슨의 핵심 질문. 복습은 이 질문마다 일정을 따로 관리한다 (ADR-027).
 * answer와 points는 사용자가 질문에 직접 답할 때 쓰는 모범 답과 핵심 포인트다. 아직 적지 않은 레슨은 null이다.
 * blanks는 빈칸 채우기 카드의 줄이다. 적지 않은 질문은 null이고 뒤집는 카드로 나온다.
 */
@Entity
@Table(name = "core_question")
public class CoreQuestion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long lessonId;

    private String externalKey;

    private int sortOrder;

    private String text;

    private String answer;

    @JdbcTypeCode(SqlTypes.JSON)
    private List<String> points;

    @JdbcTypeCode(SqlTypes.JSON)
    private List<String> blanks;

    private boolean active = true;

    protected CoreQuestion() {
    }

    public CoreQuestion(String externalKey, Long lessonId, int sortOrder, String text, String answer,
            List<String> points, List<String> blanks) {
        this.externalKey = externalKey;
        update(lessonId, sortOrder, text, answer, points, blanks);
    }

    public void update(Long lessonId, int sortOrder, String text, String answer, List<String> points,
            List<String> blanks) {
        this.lessonId = lessonId;
        this.sortOrder = sortOrder;
        this.text = text;
        this.answer = answer;
        this.points = points == null ? null : List.copyOf(points);
        this.blanks = blanks == null ? null : List.copyOf(blanks);
        this.active = true;
    }

    /** 파일에서 빠진 질문. 복습 기록이 가리킬 수 있어 지우지 않는다 */
    public void deactivate() {
        this.active = false;
    }

    public Long getId() {
        return id;
    }

    public String getExternalKey() {
        return externalKey;
    }

    public boolean isActive() {
        return active;
    }
}

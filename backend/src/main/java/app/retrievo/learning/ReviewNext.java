package app.retrievo.learning;

import java.time.LocalDate;

/**
 * 복습이 일정에 반영된 뒤의 상태 (ADR-027).
 * stage: 다음에 볼 확인의 번호(1~4), 5면 졸업. dueDate: 다음 복습 날, 졸업했으면 null.
 * relearn: 두 번 연속 놓쳤다. 화면은 다음에 묻기 전에 레슨의 그 구간을 다시 읽게 한다
 */
public record ReviewNext(int stage, LocalDate dueDate, boolean graduated, boolean relearn) {

    static ReviewNext of(CoreQuestionProgresses.Applied applied) {
        return new ReviewNext(applied.next().stage(), applied.next().dueDate(), applied.next().graduated(),
                applied.relearn());
    }
}

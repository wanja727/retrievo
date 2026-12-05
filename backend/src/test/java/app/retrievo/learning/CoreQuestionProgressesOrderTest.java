package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;

import app.retrievo.learning.CoreQuestionProgresses.Core;
import app.retrievo.learning.CoreQuestionProgresses.Due;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 오늘 복습에서 고른 질문을 내는 순서 */
class CoreQuestionProgressesOrderTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 6);

    private static Due due(long lessonId, int index, int misses) {
        Core core = new Core(lessonId * 10 + index, lessonId, "lesson-" + lessonId, "레슨 " + lessonId, "q" + index,
                index, "질문", null, null, null);
        return new Due(core, 1, misses, DAY);
    }

    private static List<String> order(List<Due> dues) {
        return CoreQuestionProgresses.byLesson(dues).stream()
                .map(d -> d.core().lessonId() + "/" + d.core().key()).toList();
    }

    @Test
    void 흩어진_한_레슨의_질문을_모아_질문_순서대로_낸다() {
        // 고른 순서: 놓친 것 먼저, 그다음 오래 밀린 순. 레슨 1의 질문이 레슨 2를 사이에 두고 뒤집혀 있다
        List<Due> picked = List.of(due(1, 3, 1), due(2, 1, 0), due(1, 1, 0), due(2, 2, 0), due(1, 2, 0));

        assertThat(order(picked)).containsExactly("1/q1", "1/q2", "1/q3", "2/q1", "2/q2");
    }

    @Test
    void 놓친_질문이_있는_레슨이_여전히_먼저_나온다() {
        List<Due> picked = List.of(due(2, 2, 1), due(1, 1, 0), due(1, 2, 0), due(2, 1, 0));

        assertThat(order(picked)).containsExactly("2/q1", "2/q2", "1/q1", "1/q2");
    }

    @Test
    void 레슨마다_질문이_하나면_고른_순서_그대로다() {
        List<Due> picked = List.of(due(3, 2, 1), due(1, 4, 0), due(2, 1, 0));

        assertThat(order(picked)).containsExactly("3/q2", "1/q4", "2/q1");
    }
}

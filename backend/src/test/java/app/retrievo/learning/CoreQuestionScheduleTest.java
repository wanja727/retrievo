package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.retrievo.learning.CoreQuestionSchedule.Kind;
import app.retrievo.learning.CoreQuestionSchedule.Next;
import java.time.LocalDate;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class CoreQuestionScheduleTest {

    private static final LocalDate DAY0 = LocalDate.of(2026, 11, 17);

    @Test
    void 제때_통과하면_배운_날부터_1일_3일_7일_18일_뒤에_확인하고_졸업한다() {
        Next next = CoreQuestionSchedule.learned(DAY0);
        assertThat(next).isEqualTo(new Next(1, DAY0.plusDays(1)));

        next = CoreQuestionSchedule.afterCheck(next.stage(), true, next.dueDate());
        assertThat(next).isEqualTo(new Next(2, DAY0.plusDays(3)));
        next = CoreQuestionSchedule.afterCheck(next.stage(), true, next.dueDate());
        assertThat(next).isEqualTo(new Next(3, DAY0.plusDays(7)));
        next = CoreQuestionSchedule.afterCheck(next.stage(), true, next.dueDate());
        assertThat(next).isEqualTo(new Next(4, DAY0.plusDays(18)));
        next = CoreQuestionSchedule.afterCheck(next.stage(), true, next.dueDate());
        assertThat(next).isEqualTo(new Next(5, null));
        assertThat(next.graduated()).isTrue();
    }

    @Test
    void 놓치면_다음_날_다시_묻고_한_단계만_뒤로_간다() {
        assertThat(CoreQuestionSchedule.afterCheck(4, false, DAY0)).isEqualTo(new Next(3, DAY0.plusDays(1)));
        assertThat(CoreQuestionSchedule.afterCheck(2, false, DAY0)).isEqualTo(new Next(1, DAY0.plusDays(1)));
        // 첫 단계 아래로는 내려가지 않는다
        assertThat(CoreQuestionSchedule.afterCheck(1, false, DAY0)).isEqualTo(new Next(1, DAY0.plusDays(1)));
    }

    @Test
    void 졸업했거나_없는_단계는_확인할_수_없다() {
        assertThatThrownBy(() -> CoreQuestionSchedule.afterCheck(5, true, DAY0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CoreQuestionSchedule.afterCheck(0, true, DAY0))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 두_번_연속_놓치면_다시_배우게_한다() {
        assertThat(CoreQuestionSchedule.relearn(0)).isFalse();
        assertThat(CoreQuestionSchedule.relearn(1)).isFalse();
        assertThat(CoreQuestionSchedule.relearn(2)).isTrue();
    }

    @Test
    void 질문_넷인_레슨은_회차마다_설명이_하나씩_늘고_졸업_확인은_모두_설명이다() {
        assertThat(explains(1)).isEqualTo(1);
        assertThat(explains(2)).isEqualTo(2);
        assertThat(explains(3)).isEqualTo(3);
        assertThat(explains(4)).isEqualTo(4);
    }

    @Test
    void 어느_질문도_졸업_전까지_문제로만_남거나_설명으로만_남지_않는다() {
        for (int index = 0; index < 4; index++) {
            int i = index;
            long explains = IntStream.rangeClosed(1, 3)
                    .filter(stage -> CoreQuestionSchedule.kind(stage, i, 0, true, true) == Kind.EXPLAIN)
                    .count();
            assertThat(explains).as("질문 %d", index).isBetween(1L, 2L);
        }
    }

    @Test
    void 포인트가_없으면_늘_문제이고_놓쳤거나_안_푼_문제가_없으면_설명이다() {
        // 1단계의 둘째 질문은 본래 문제다
        assertThat(CoreQuestionSchedule.kind(1, 1, 0, true, true)).isEqualTo(Kind.PROBLEM);
        assertThat(CoreQuestionSchedule.kind(1, 1, 1, true, true)).isEqualTo(Kind.EXPLAIN);
        assertThat(CoreQuestionSchedule.kind(1, 1, 0, true, false)).isEqualTo(Kind.EXPLAIN);

        assertThat(CoreQuestionSchedule.kind(4, 0, 2, false, false)).isEqualTo(Kind.PROBLEM);
    }

    private static long explains(int stage) {
        return IntStream.range(0, 4)
                .filter(index -> CoreQuestionSchedule.kind(stage, index, 0, true, true) == Kind.EXPLAIN)
                .count();
    }
}

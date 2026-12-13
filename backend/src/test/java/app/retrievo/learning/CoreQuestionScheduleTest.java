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
                    .filter(stage -> CoreQuestionSchedule.kind(stage, i, 0, true, false, true) == Kind.EXPLAIN)
                    .count();
            assertThat(explains).as("질문 %d", index).isBetween(1L, 2L);
        }
    }

    @Test
    void 포인트가_없으면_늘_문제이고_놓쳤거나_안_푼_문제가_없으면_설명이다() {
        // 1단계의 둘째 질문은 본래 문제다
        assertThat(CoreQuestionSchedule.kind(1, 1, 0, true, false, true)).isEqualTo(Kind.PROBLEM);
        assertThat(CoreQuestionSchedule.kind(1, 1, 1, true, false, true)).isEqualTo(Kind.EXPLAIN);
        assertThat(CoreQuestionSchedule.kind(1, 1, 0, true, false, false)).isEqualTo(Kind.EXPLAIN);

        assertThat(CoreQuestionSchedule.kind(4, 0, 2, false, false, false)).isEqualTo(Kind.PROBLEM);
    }

    @Test
    void 빈칸_문장이_있으면_설명_대신_빈칸_채우기로_확인한다() {
        // 설명으로 정해지는 자리(졸업 확인, 놓친 질문, 안 푼 문제가 없는 질문)가 모두 빈칸 채우기가 된다
        assertThat(CoreQuestionSchedule.kind(4, 0, 0, true, true, true)).isEqualTo(Kind.BLANKS);
        assertThat(CoreQuestionSchedule.kind(1, 1, 1, true, true, true)).isEqualTo(Kind.BLANKS);
        assertThat(CoreQuestionSchedule.kind(1, 1, 0, true, true, false)).isEqualTo(Kind.BLANKS);
        // 문제로 정해지는 자리는 그대로 문제다
        assertThat(CoreQuestionSchedule.kind(1, 1, 0, true, true, true)).isEqualTo(Kind.PROBLEM);
        for (int stage = 1; stage <= 4; stage++) {
            for (int index = 0; index < 4; index++) {
                Kind without = CoreQuestionSchedule.kind(stage, index, 0, true, false, true);
                Kind with = CoreQuestionSchedule.kind(stage, index, 0, true, true, true);
                assertThat(with).isEqualTo(without == Kind.EXPLAIN ? Kind.BLANKS : without);
            }
        }
    }

    @Test
    void 빈칸의_첫_힌트는_졸업_확인_전까지만_봐도_된다() {
        assertThat(CoreQuestionSchedule.freeHints(1)).isEqualTo(1);
        assertThat(CoreQuestionSchedule.freeHints(3)).isEqualTo(1);
        assertThat(CoreQuestionSchedule.freeHints(4)).isZero();
    }

    private static long explains(int stage) {
        return IntStream.range(0, 4)
                .filter(index -> CoreQuestionSchedule.kind(stage, index, 0, true, false, true) == Kind.EXPLAIN)
                .count();
    }
}

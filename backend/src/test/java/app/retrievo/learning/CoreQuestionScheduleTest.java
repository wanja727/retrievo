package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.retrievo.learning.CoreQuestionSchedule.Kind;
import app.retrievo.learning.CoreQuestionSchedule.Next;
import java.time.LocalDate;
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
    void 확인은_늘_빈칸_채우기이고_빈칸_문장이_없으면_설명_포인트도_없으면_문제다() {
        assertThat(CoreQuestionSchedule.kind(true, true)).isEqualTo(Kind.BLANKS);
        assertThat(CoreQuestionSchedule.kind(true, false)).isEqualTo(Kind.EXPLAIN);
        assertThat(CoreQuestionSchedule.kind(false, false)).isEqualTo(Kind.PROBLEM);
    }

    @Test
    void 빈칸의_첫_힌트는_졸업_확인_전까지만_봐도_된다() {
        assertThat(CoreQuestionSchedule.freeHints(1)).isEqualTo(1);
        assertThat(CoreQuestionSchedule.freeHints(3)).isEqualTo(1);
        assertThat(CoreQuestionSchedule.freeHints(4)).isZero();
    }
}

package app.retrievo.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ReminderCopyTest {

    @Test
    void 날마다_다른_문구가_가고_어느_문구에나_질문_수와_레슨_제목이_들어간다() {
        Set<String> titles = new HashSet<>();
        for (long day = 0; day < 8; day++) {
            ReminderCopy.Note note = ReminderCopy.of(3, "인덱스", 0, 7 + day);
            String words = note.title() + " " + note.body();
            assertThat(words).contains("3개").contains("인덱스");
            titles.add(note.title());
        }
        assertThat(titles).hasSize(4);
        // 이어지는 날에는 문구가 다르다
        assertThat(ReminderCopy.of(3, "인덱스", 0, 10).title()).isNotEqualTo(ReminderCopy.of(3, "인덱스", 0, 11).title());
    }

    @Test
    void 걸리는_시간은_질문_하나에_30초로_잡아_분으로_올린다() {
        assertThat(ReminderCopy.of(1, "인덱스", 0, 0).body()).contains("1분이면");
        assertThat(ReminderCopy.of(3, "인덱스", 0, 0).body()).contains("2분이면");
        assertThat(ReminderCopy.of(10, "인덱스", 0, 0).body()).contains("5분이면");
    }

    @Test
    void 복습이_사흘_넘게_밀린_사람에게는_양보다_하나만을_말한다() {
        assertThat(ReminderCopy.of(10, "인덱스", 2, 0).title()).isEqualTo("오늘 꺼낼 질문 10개");
        Set<String> titles = new HashSet<>();
        for (long day = 0; day < 4; day++) {
            ReminderCopy.Note note = ReminderCopy.of(10, "인덱스", 3, day);
            assertThat(note.title() + " " + note.body()).contains("10개").contains("인덱스");
            assertThat(note.title()).doesNotContain("10개");
            titles.add(note.title());
        }
        assertThat(titles).hasSize(2);
    }

    @Test
    void 긴_레슨_제목은_줄이고_음수인_수로도_문구를_고른다() {
        String longTitle = "트랜잭션 격리 수준과 팬텀 리드를 막는 넥스트 키 락의 동작";
        ReminderCopy.Note note = ReminderCopy.of(2, longTitle, 0, 1);
        assertThat(note.title()).startsWith("트랜잭션 격리 수준과").contains("…").doesNotContain(longTitle);
        assertThat(note.title().length()).isLessThan(40);
        assertThat(ReminderCopy.of(2, "인덱스", 0, -3).title()).isNotBlank();
    }
}

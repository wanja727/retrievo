package app.retrievo.learning;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** 빈칸 판정. 화면의 frontend/src/lib/blanks.test.ts와 같은 경우를 본다: 두 곳의 판정이 어긋나면 안 된다 */
class BlanksTest {

    @Test
    void 줄에서_빈칸마다_받아_주는_답을_읽는다() {
        assertThat(Blanks.answers("전부 {반영|커밋}하거나 전부 {취소|롤백|되돌림}하는 작업 단위예요 (ACID의 원자성이에요)"))
                .containsExactly(List.of("반영", "커밋"), List.of("취소", "롤백", "되돌림"));
        assertThat(Blanks.answers("빈칸이 없는 줄이에요")).isEmpty();
    }

    @Test
    void 문장_끝_괄호_안은_빈칸으로_보지_않는다() {
        assertThat(Blanks.answers("{프록시}가 들어 있어요 ({가짜} 객체예요)")).containsExactly(List.of("프록시"));
        // 문장 가운데의 괄호는 덧붙임이 아니다
        assertThat(Blanks.answers("값이 달라지는 것({반복 불가능 읽기})을 막아요")).containsExactly(List.of("반복 불가능 읽기"));
    }

    @Test
    void 띄어쓰기와_대소문자와_코드_표시와_잇는_기호는_무시한다() {
        assertThat(Blanks.right("변경감지", List.of("변경 감지"))).isTrue();
        assertThat(Blanks.right(" Fetch  Join ", List.of("fetch join"))).isTrue();
        assertThat(Blanks.right("version", List.of("`@Version`"))).isTrue();
        assertThat(Blanks.right("table per class", List.of("TABLE_PER_CLASS"))).isTrue();
        assertThat(Blanks.right("em.clear", List.of("emclear"))).isTrue();
    }

    @Test
    void 받아_주는_답_가운데_하나와_같아야_하고_비워_두면_틀린_것이다() {
        List<String> accepted = List.of("스냅샷", "스냅숏", "snapshot");
        assertThat(Blanks.right("snapshot", accepted)).isTrue();
        assertThat(Blanks.right("스냅", accepted)).isFalse();
        assertThat(Blanks.right("", accepted)).isFalse();
        assertThat(Blanks.right("  ", accepted)).isFalse();
        assertThat(Blanks.right(null, accepted)).isFalse();
    }

    @Test
    void 한글은_조합형으로_와도_같은_글자로_본다() {
        // "커밋"을 자모로 풀어 쓴 것 (NFD)
        assertThat(Blanks.right("커밋", List.of("커밋"))).isTrue();
    }

    @Test
    void 줄은_모든_빈칸을_맞혀야_맞은_것이다() {
        String line = "{`mappedBy`|맵드바이}를 적은 반대쪽은 {읽기|조회}만 해요";
        assertThat(Blanks.lineRight(line, List.of("mappedby", "조회"))).isTrue();
        assertThat(Blanks.lineRight(line, List.of("mappedby", "쓰기"))).isFalse();
        assertThat(Blanks.lineRight(line, List.of("mappedby"))).isFalse();
        assertThat(Blanks.lineRight("빈칸이 없는 줄이에요", List.of())).isFalse();
    }
}

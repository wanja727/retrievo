package app.retrievo.reminder;

import java.util.List;

/**
 * 복습 알림의 문구. 같은 문구가 매일 오면 읽지 않고 넘기게 되어서 몇 가지를 날마다 돌려 쓴다.
 *
 * <ul>
 *   <li>모든 문구에 복습할 질문 수가 들어간다. 얼마나 걸리는지 알아야 누른다</li>
 *   <li>레슨 제목은 오늘 복습에서 처음 나올 질문의 레슨이다. 그래서 "~부터"라고 쓴다</li>
 *   <li>복습이 OVERDUE_DAYS일 넘게 밀린 사람에게는 양보다 "하나만"을 말한다. 밀린 양을 앞세우면 더 열기 싫어진다</li>
 *   <li>탓하거나 조르는 말은 쓰지 않는다. 알림을 끄게 만드는 가장 흔한 이유다</li>
 *   <li>닉네임, 질문, 답은 넣지 않는다. 잠금 화면에 보이고 푸시 서비스를 거친다</li>
 * </ul>
 */
final class ReminderCopy {

    /** 가장 오래 밀린 복습이 이만큼 지났으면 오랜만에 온 사람으로 본다 */
    static final int OVERDUE_DAYS = 3;
    /** 핵심 질문 하나를 복습하는 데 걸리는 시간으로 잡은 값(초). "N분이면 끝나요"에 쓴다 */
    private static final int SECONDS_PER_QUESTION = 30;
    /** 알림 제목에 넣는 레슨 제목의 길이. 넘으면 줄인다. 휴대폰의 알림 제목은 한 줄이다 */
    private static final int LESSON_TITLE_LIMIT = 24;

    record Note(String title, String body) {
    }

    /** due: 오늘 할 복습 수. lesson: 처음 나올 질문의 레슨 제목. minutes: 걸리는 시간(분) */
    private interface Line {
        Note write(int due, String lesson, int minutes);
    }

    private static final List<Line> REGULAR = List.of(
            (due, lesson, minutes) -> new Note(
                    "오늘 꺼낼 질문 " + due + "개",
                    lesson + "부터예요. " + minutes + "분이면 끝나요."),
            (due, lesson, minutes) -> new Note(
                    lesson + ", 아직 기억나요?",
                    "질문 " + due + "개를 꺼내 볼 시간이에요. " + minutes + "분이면 끝나요."),
            (due, lesson, minutes) -> new Note(
                    minutes + "분만 꺼내 보면 오래 남아요",
                    lesson + "부터 질문 " + due + "개가 기다려요."),
            (due, lesson, minutes) -> new Note(
                    "잊기 전에 한 번 꺼내 볼까요?",
                    lesson + "부터 질문 " + due + "개, " + minutes + "분이면 끝나요."));

    private static final List<Line> OVERDUE = List.of(
            (due, lesson, minutes) -> new Note(
                    "오랜만이에요. 하나만 꺼내 볼까요?",
                    lesson + "부터예요. 오늘은 질문 " + due + "개만 보면 돼요."),
            (due, lesson, minutes) -> new Note(
                    lesson + ", 다시 꺼내 볼까요?",
                    "한 문제만 풀어도 괜찮아요. 오늘 볼 질문은 " + due + "개예요."));

    private ReminderCopy() {
    }

    /**
     * seed: 문구를 고르는 수. 같은 사용자에게 날마다 다른 문구가 가도록 사용자 번호와 날짜를 더한 값을 준다.
     * overdueDays: 가장 오래 밀린 복습이 며칠 지났는지 (오늘이 복습할 날이면 0)
     */
    static Note of(int due, String lessonTitle, long overdueDays, long seed) {
        int minutes = Math.max(1, (due * SECONDS_PER_QUESTION + 59) / 60);
        List<Line> lines = overdueDays >= OVERDUE_DAYS ? OVERDUE : REGULAR;
        return lines.get((int) Math.floorMod(seed, (long) lines.size())).write(due, shorten(lessonTitle), minutes);
    }

    private static String shorten(String title) {
        String trimmed = title.strip();
        return trimmed.length() <= LESSON_TITLE_LIMIT ? trimmed : trimmed.substring(0, LESSON_TITLE_LIMIT - 1).strip() + "…";
    }
}

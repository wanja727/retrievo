package app.retrievo.learning;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 빈칸 문장의 판정 (docs/content-format.md "빈칸 문장"). 화면의 {@code frontend/src/lib/blanks.ts}와 같은 규칙이다.
 * 화면은 적는 동안 맞은 칸을 바로 알려 주려고 같은 판정을 먼저 하고, 일정에 반영하는 판정은 여기서 다시 한다.
 * 두 곳이 어긋나면 화면에서 맞았다고 본 답이 놓친 것으로 남는다. 규칙을 바꾸면 두 곳과 두 테스트를 함께 고친다.
 *
 * <ul>
 *   <li>빈칸은 {@code {답|같은 답으로 받아 주는 말}}로 적는다
 *   <li>견줄 때 띄어쓰기, 영문 대소문자, 코드 표시(`)와 낱말을 잇는 기호(@ _ - . ' ")는 무시한다
 *   <li>비워 둔 칸은 틀린 것이다
 * </ul>
 */
final class Blanks {

    private static final Pattern MARK = Pattern.compile("\\{([^{}]+)}");
    /** 문장 끝 괄호는 답을 본 뒤에 읽는 풀이다. 빈칸은 그 앞에만 있다 (화면의 splitPoint와 같다) */
    private static final Pattern ASIDE = Pattern.compile("^(.*\\S)\\s*\\(([^()]*)\\)\\s*$", Pattern.DOTALL);
    private static final Pattern IGNORED = Pattern.compile("[\\s`@_\\-.'\"]", Pattern.UNICODE_CHARACTER_CLASS);

    private Blanks() {
    }

    /** 한 줄의 빈칸마다 받아 주는 답 */
    static List<List<String>> answers(String line) {
        List<List<String>> blanks = new ArrayList<>();
        Matcher aside = ASIDE.matcher(line);
        Matcher m = MARK.matcher(aside.matches() ? aside.group(1) : line);
        while (m.find()) {
            blanks.add(List.of(m.group(1).split("\\|")));
        }
        return blanks;
    }

    static String normalize(String text) {
        return IGNORED.matcher(Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT))
                .replaceAll("");
    }

    static boolean right(String input, List<String> accepted) {
        String typed = normalize(input == null ? "" : input);
        return !typed.isEmpty() && accepted.stream().anyMatch(answer -> normalize(answer).equals(typed));
    }

    /** 한 줄의 모든 빈칸을 맞혔는가. 적은 답의 수가 빈칸의 수와 다르면 틀린 것이다 */
    static boolean lineRight(String line, List<String> inputs) {
        List<List<String>> blanks = answers(line);
        if (blanks.isEmpty() || inputs == null || inputs.size() != blanks.size()) {
            return false;
        }
        for (int i = 0; i < blanks.size(); i++) {
            if (!right(inputs.get(i), blanks.get(i))) {
                return false;
            }
        }
        return true;
    }
}

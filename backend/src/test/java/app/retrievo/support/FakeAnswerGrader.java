package app.retrievo.support;

import app.retrievo.grading.AnswerGrader;
import java.util.ArrayList;
import java.util.List;

/**
 * 테스트용 채점기. 모델을 부르지 않는다.
 * 답에 "포인트1"처럼 번호를 적으면 그 포인트가 들어 있다고 판정한다. "전부"는 모든 포인트다.
 * fail()을 부르면 다음 채점부터 실패한다 (모델을 부를 수 없는 상황).
 */
public class FakeAnswerGrader implements AnswerGrader {

    private boolean failing;
    private int calls;

    public void reset() {
        failing = false;
        calls = 0;
    }

    public void fail() {
        failing = true;
    }

    public int calls() {
        return calls;
    }

    @Override
    public Grade grade(String question, List<String> points, String answer) {
        calls++;
        if (failing) {
            throw new GradingFailedException("테스트: 채점 모델을 부를 수 없다", null);
        }
        List<PointResult> results = new ArrayList<>();
        for (int i = 0; i < points.size(); i++) {
            boolean included = answer.contains("전부") || answer.contains("포인트" + (i + 1));
            results.add(new PointResult(included, included ? "들어 있어요" : "빠졌어요"));
        }
        return new Grade(results, new Usage(100, 20, 5));
    }
}

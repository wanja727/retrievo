package app.retrievo.grading;

import java.util.Map;
import java.util.Optional;

/**
 * 채점 모델의 토큰 단가. 채점 비용을 어림할 때 쓴다 (운영 지표 화면, 채점 측정 도구 GradingEval).
 * 실제 청구액은 Anthropic 콘솔에서 본다. 모델이나 단가가 바뀌면 이 표를 고친다
 */
public final class GradingPrices {

    /** 100만 토큰당 달러. 2026-11 기준 */
    public record Price(double inputPerMillion, double outputPerMillion) {
    }

    /** 원으로 어림할 때 쓰는 환율 */
    public static final double WON_PER_DOLLAR = 1400;

    private static final Map<String, Price> PRICES = Map.of(
            "claude-haiku-5-5", new Price(0.10, 0.50),
            "claude-sonnet-5-5", new Price(2.00, 10.00));

    private GradingPrices() {
    }

    public static Optional<Price> of(String model) {
        return Optional.ofNullable(model).map(PRICES::get);
    }

    /** 이 모델로 쓴 토큰의 어림 비용(원). 단가를 모르는 모델이면 비어 있다 */
    public static Optional<Double> won(String model, long inputTokens, long outputTokens) {
        return of(model).map(p -> (inputTokens * p.inputPerMillion() + outputTokens * p.outputPerMillion())
                / 1_000_000 * WON_PER_DOLLAR);
    }
}

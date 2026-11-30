package app.retrievo.grading;

import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 채점기를 만든다. API 키(ANTHROPIC_API_KEY)가 없어도 서버는 뜬다. 그때는 채점이 늘 실패하고 화면은 스스로 체크하기로 넘어간다.
 * 채점은 사용자가 답을 낸 뒤 화면 앞에서 기다리는 호출이라, 오래 걸리면 다시 부르지 않고 끊는다.
 */
@Configuration(proxyBeanMethods = false)
class GradingConfig {

    private static final Logger log = LoggerFactory.getLogger(GradingConfig.class);

    @Bean
    AnswerGrader answerGrader(
            @Value("${retrievo.grading.api-key}") String apiKey,
            @Value("${retrievo.grading.model}") String model,
            @Value("${retrievo.grading.timeout}") Duration timeout) {
        // 비밀값을 붙여 넣을 때 끝에 줄바꿈이 따라오면 요청 머리말을 만들지 못해 모든 채점이 실패한다. 앞뒤 공백은 떼고 쓴다
        if (apiKey.isBlank()) {
            log.warn("ANTHROPIC_API_KEY가 없다. 핵심 질문의 답을 채점하지 못하고 스스로 체크하기만 된다");
            return (question, points, answer) -> {
                throw new AnswerGrader.GradingFailedException("채점 API 키가 설정되지 않았다", null);
            };
        }
        return new ClaudeAnswerGrader(
                AnthropicOkHttpClient.builder().apiKey(apiKey.strip()).timeout(timeout).maxRetries(0).build(), model);
    }
}

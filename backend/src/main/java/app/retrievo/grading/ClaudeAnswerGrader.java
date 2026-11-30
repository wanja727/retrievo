package app.retrievo.grading;

import com.anthropic.client.AnthropicClient;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.StructuredMessage;
import com.anthropic.models.messages.StructuredMessageCreateParams;
import com.fasterxml.jackson.annotation.JsonPropertyDescription;
import java.util.ArrayList;
import java.util.List;

/** Claude로 채점한다. 답의 형식은 구조화 출력으로 고정한다 */
public final class ClaudeAnswerGrader implements AnswerGrader {

    private static final long MAX_TOKENS = 2000;

    private final AnthropicClient client;
    private final String model;

    public ClaudeAnswerGrader(AnthropicClient client, String model) {
        this.client = client;
        this.model = model;
    }

    /** 모델이 내는 답의 모양 */
    public record Grading(List<Judgement> points) {
    }

    public record Judgement(
            @JsonPropertyDescription("포인트의 번호. 1부터") int number,
            @JsonPropertyDescription("이 포인트의 내용이 답에 들어 있는가") boolean included,
            @JsonPropertyDescription("학습자에게 보여 줄 한 문장. 해요체") String comment) {
    }

    @Override
    public Grade grade(String question, List<String> points, String answer) {
        StructuredMessageCreateParams<Grading> params = MessageCreateParams.builder()
                .model(model)
                .maxTokens(MAX_TOKENS)
                .system(GradingPrompt.SYSTEM)
                .outputConfig(Grading.class)
                .addUserMessage(GradingPrompt.user(question, points, answer))
                .build();

        long started = System.nanoTime();
        try {
            return gradeOnce(params, points.size(), started);
        } catch (MalformedGradingException e) {
            // 모델이 가끔 번호를 겹치거나 포인트보다 많이 낸다 (측정에서 1,697번에 3번). 한 번만 다시 묻는다
            return gradeOnce(params, points.size(), started);
        }
    }

    /** 모델은 답했지만 판정의 번호가 포인트와 맞지 않는다. 다시 물으면 대개 맞게 온다 */
    static final class MalformedGradingException extends GradingFailedException {
        MalformedGradingException(String message) {
            super(message, null);
        }
    }

    private Grade gradeOnce(StructuredMessageCreateParams<Grading> params, int count, long started) {
        StructuredMessage<Grading> response;
        try {
            response = client.messages().create(params);
        } catch (RuntimeException e) {
            throw new GradingFailedException("채점 모델을 부르지 못했다: " + rootCause(e), e);
        }
        long millis = (System.nanoTime() - started) / 1_000_000;

        Grading grading;
        try {
            grading = response.content().stream()
                    .flatMap(block -> block.text().stream())
                    .map(text -> text.text())
                    .findFirst()
                    .orElseThrow(() -> new IllegalStateException("답에 글이 없다 (stop_reason: "
                            + response.stopReason().map(Object::toString).orElse("?") + ")"));
        } catch (RuntimeException e) {
            throw new GradingFailedException("채점 결과를 읽지 못했다: " + e.getMessage(), e);
        }
        return new Grade(inOrder(grading, count),
                new Usage(response.usage().inputTokens(), response.usage().outputTokens(), millis));
    }

    /** SDK는 연결 실패를 "Request failed"로만 알린다. 왜 실패했는지는 맨 안쪽 예외에 있다 */
    private static String rootCause(Throwable e) {
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        String outer = e.getMessage();
        return root == e ? outer : outer + " (" + root.getClass().getSimpleName() + ": " + root.getMessage() + ")";
    }

    /** 번호 순서로 맞춘다. 빠지거나 겹친 번호가 있으면 채점 실패로 본다 */
    static List<PointResult> inOrder(Grading grading, int count) {
        PointResult[] results = new PointResult[count];
        if (grading == null || grading.points() == null) {
            throw new GradingFailedException("채점 결과가 비었다", null);
        }
        for (Judgement j : grading.points()) {
            int index = j.number() - 1;
            if (index < 0 || index >= count || results[index] != null) {
                throw new MalformedGradingException("포인트 번호가 맞지 않는다: " + j.number());
            }
            results[index] = new PointResult(j.included(), j.comment() == null ? "" : j.comment().strip());
        }
        List<PointResult> list = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            if (results[i] == null) {
                throw new MalformedGradingException("포인트 " + (i + 1) + "의 판정이 없다");
            }
            list.add(results[i]);
        }
        return list;
    }
}

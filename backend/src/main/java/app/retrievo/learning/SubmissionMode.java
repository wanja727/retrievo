package app.retrievo.learning;

/**
 * LESSON: 레슨에서 풀기. 배우는 중인 개념이면 배운 날 기준을 센다.
 * DELAYED_CHECK: 오늘 예정된 지연 확인에 답하기. 단계를 올리거나 내린다.
 * REVIEW: 오늘 예정된 핵심 질문의 복습에 문제로 답하기. 그 질문의 일정을 바꾼다 (ADR-027).
 *   개념 단위의 DELAYED_CHECK를 대신한다. 화면이 옮겨 갈 때까지 둘 다 받는다
 *   포인트를 아직 적지 않은 질문에만 쓴다 (2026-12-18)
 * PRACTICE: 연습. 복습 끝의 적용 문제, 지연 확인에서 틀린 뒤 다시 배우기, 끝낸 레슨 다시 풀기. 기록만 하고 일정은 바꾸지 않는다 (ADR-021)
 */
public enum SubmissionMode {
    LESSON,
    DELAYED_CHECK,
    REVIEW,
    PRACTICE
}

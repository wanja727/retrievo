package app.retrievo.learning;

import java.time.LocalDate;

/**
 * 핵심 질문의 복습 기준 (ADR-027). 상태 저장 없이 다음 단계와 날짜, 확인 방식만 계산한다.
 *
 * <ul>
 *   <li>단계 = 다음에 볼 확인의 번호. 1~4 = 확인을 기다리는 중, 5 = 졸업
 *   <li>배운 날: 그 질문의 문제를 맞히면 1단계. 다음 날 첫 확인을 잡는다
 *   <li>확인을 통과하면 다음 단계. 간격은 1일 → 2일 → 4일 → 11일이라, 제때 확인하면 배운 날부터 1일, 3일, 7일, 18일 뒤가 된다
 *   <li>놓치면 다음 날 다시 묻고, 간격은 한 단계만 뒤로 간다 (처음으로 되돌리지 않는다. 잊었어도 다시 배우는 것은 빠르다)
 *   <li>두 번 연속 놓치면 더 묻기 전에 레슨의 그 구간을 다시 배우게 한다. 반복이 아니라 이해의 문제이기 때문이다
 *   <li>네 번째 확인을 통과하면 졸업. 더는 묻지 않는다
 * </ul>
 *
 * 확인은 문제를 풀거나 직접 답하는 것이다. 처음에는 문제가 많고 갈수록 직접 답하는 것이 늘며, 졸업 확인은 늘 직접 답한다.
 * 떠올리기에 성공하는 것이 먼저이고, 뒤로 갈수록 더 어렵게 꺼내야 오래 남는다.
 * 직접 답하는 확인은 빈칸 채우기다 (2026-12-07). 처음에는 말이나 글로 답하고 모델이 채점했는데, 판정을 맞추기 어렵고
 * 소리 내어 답하는 것이 부담이었다. 말로 답하기는 면접 대비 연습으로 옮겼고, 빈칸 문장이 없는 질문에만 남아 있다.
 *
 * 근거: 첫 복습은 하루 뒤(망각은 첫 하루에 가장 가파르다. Anki, SM-2, Leitner도 같다),
 * 맞힐 때까지 배운 뒤 간격을 둔 재학습 서너 번(Rawson &amp; Dunlosky),
 * 간격은 기억하려는 기간의 10~20%(Cepeda 외 2008).
 * 1일, 3일, 7일, 18일이라는 날짜 자체는 직접 정한 값이다. 확인의 첫 시도 통과율이 80~90%대에 오도록 조정한다.
 */
final class CoreQuestionSchedule {

    static final int FIRST = 1;
    static final int LAST = 4;
    static final int GRADUATED = 5;

    /**
     * 하루에 새 레슨 하나를 배우는 사람에게 하루에 묻는 질문 수. 넘치면 다음 날로 넘긴다. 며칠 쉬고 돌아왔을 때 쌓인 양에 질리지 않게 한다.
     * 레슨을 더 배우기로 한 사람은 그만큼 곱한다 ({@link StudyPace}). 넘긴 질문도 원하면 그날 더 할 수 있다 ({@link ReviewController})
     */
    static final int DAILY_LIMIT = 20;

    /** 연속으로 이만큼 놓치면 더 묻기 전에 그 구간을 다시 배우게 한다 */
    static final int RELEARN_AFTER_MISSES = 2;

    private CoreQuestionSchedule() {
    }

    /**
     * 확인 방식. 직접 답하는 확인은 빈칸 문장이 있으면 빈칸 채우기(BLANKS), 없으면 말이나 글로 답하기(EXPLAIN)다.
     * 복습 기록(review_check.kind)에는 둘 다 EXPLAIN으로 남는다: 어떤 방식이었는지는 답의 method가 말한다
     */
    enum Kind {
        PROBLEM,
        EXPLAIN,
        BLANKS
    }

    /** 확인 뒤 상태. 졸업했으면 dueDate는 null */
    record Next(int stage, LocalDate dueDate) {

        boolean graduated() {
            return stage == GRADUATED;
        }
    }

    /** 단계 stage에 막 올라섰을 때 그 확인까지의 날 수 */
    static int gapDays(int stage) {
        return switch (stage) {
            case 1 -> 1;
            case 2 -> 2;
            case 3 -> 4;
            case 4 -> 11;
            default -> throw new IllegalArgumentException("확인을 기다리는 단계는 1~4다: " + stage);
        };
    }

    /** 배운 날에 그 질문의 문제를 맞혔을 때 */
    static Next learned(LocalDate today) {
        return new Next(FIRST, today.plusDays(gapDays(FIRST)));
    }

    /** 확인 결과에 따른 다음 상태. stage는 확인 전 단계(1~4) */
    static Next afterCheck(int stage, boolean passed, LocalDate today) {
        if (stage < FIRST || stage > LAST) {
            throw new IllegalArgumentException("확인을 기다리는 단계는 1~4다: " + stage);
        }
        if (!passed) {
            return new Next(Math.max(FIRST, stage - 1), today.plusDays(1));
        }
        int next = stage + 1;
        return next == GRADUATED ? new Next(GRADUATED, null) : new Next(next, today.plusDays(gapDays(next)));
    }

    /**
     * 빈칸 채우기에서 보고도 통과로 치는 힌트 단계 (2026-12-14). 1~3단계의 확인은 첫 힌트(한글은 초성, 영문은 첫 글자)까지,
     * 졸업 확인(4단계)은 힌트 없이 맞혀야 한다.
     * 받아 주는 답이 여럿인 빈칸에서는 개념을 알아도 어느 낱말을 적으라는 것인지 몰라 힌트를 보게 된다. 첫 힌트는 그것을 알려 주는 정도라
     * 놓친 것으로 치면 너무 엄하다. 졸업은 "18일 뒤에도 혼자 꺼냈다"는 뜻이라 그대로 둔다.
     * 화면의 {@code frontend/src/lib/blanks.ts} freeHints와 같은 기준이다. 바꾸면 두 곳을 함께 고친다
     */
    static int freeHints(int stage) {
        return stage >= LAST ? 0 : 1;
    }

    static boolean relearn(int misses) {
        return misses >= RELEARN_AFTER_MISSES;
    }

    /**
     * 이번 확인을 문제로 할지 설명으로 할지.
     *
     * <ul>
     *   <li>포인트를 아직 적지 않은 질문은 설명을 채점할 수 없어서 늘 문제다
     *   <li>졸업 확인(4단계)과, 지난번에 놓친 질문은 설명이다
     *   <li>아직 안 푼 문제가 없으면 설명이다. 같은 문제를 다시 내면 답의 자리를 기억해서 맞힌다
     *   <li>그 밖에는 단계와 질문의 순서로 나눈다. 질문 넷 가운데 1단계는 하나, 2단계는 둘, 3단계는 셋이 설명이다
     * </ul>
     *
     * index는 레슨 안에서 질문의 순서(0부터). 설명으로 정해진 확인은 빈칸 문장이 있으면 빈칸 채우기로 낸다
     */
    static Kind kind(int stage, int index, int misses, boolean hasPoints, boolean hasBlanks,
            boolean hasFreshProblem) {
        if (!hasPoints) {
            return Kind.PROBLEM;
        }
        Kind direct = hasBlanks ? Kind.BLANKS : Kind.EXPLAIN;
        if (stage >= LAST || misses > 0 || !hasFreshProblem) {
            return direct;
        }
        return (index + rotation(stage)) % 4 < stage ? direct : Kind.PROBLEM;
    }

    /** 단계마다 설명을 맡는 질문이 달라지게 민다. 한 질문만 계속 설명하거나 계속 문제로 남지 않는다 */
    private static int rotation(int stage) {
        return switch (stage) {
            case 1 -> 0;
            case 2 -> 3;
            default -> 1;
        };
    }
}

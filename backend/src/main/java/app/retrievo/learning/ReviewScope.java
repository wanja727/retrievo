package app.retrievo.learning;

import app.retrievo.plan.Plans;

/**
 * 사용자가 복습할 수 있는 핵심 질문의 범위 (요금제 권한, {@link Plans}).
 * all이면 모든 레슨, 아니면 과정마다 앞의 freeLessonsPerUnit개 레슨의 질문만.
 * 범위 밖 질문의 복습 일정은 지우지 않고 멈춘다. 다시 구독하면 밀린 날부터 이어진다
 */
record ReviewScope(boolean all, int freeLessonsPerUnit) {

    static final ReviewScope ALL = new ReviewScope(true, 0);

    static ReviewScope of(Plans.Access access) {
        return access.full() ? ALL : new ReviewScope(false, access.freeLessonsPerUnit());
    }

    /**
     * 핵심 질문 id를 담은 칸을 범위로 거르는 SQL 조건. " and ..."로 시작하고, 전부면 빈 문자열이다.
     * freeLessonsPerUnit은 설정값(정수)이라 SQL에 그대로 넣어도 된다
     */
    String filter(String coreQuestionIdColumn) {
        if (all) {
            return "";
        }
        return " and " + coreQuestionIdColumn + " in (select fc.id from core_question fc"
                + " join lesson_rank fr on fr.lesson_id = fc.lesson_id where fr.rank_in_unit <= "
                + freeLessonsPerUnit + ")";
    }
}

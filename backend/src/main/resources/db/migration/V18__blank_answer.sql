-- 매일 복습의 확인을 빈칸 채우기로 바꾼다 (docs/roadmap.md "빈칸 채우기 카드", 2026-12-07).
-- 빈칸에 적은 답도 핵심 질문에 직접 답한 기록이라 explanation_answer에 남긴다. 그래서 method에 BLANK를 더한다.
-- method: BLANK = 빈칸 문장(core_question.blanks)의 빈칸에 낱말을 적고, 서버가 정해 둔 답과 같은지 본다. 모델을 부르지 않는다
-- answer_text: BLANK는 적은 낱말과 본 힌트를 JSON으로 남긴다 ({"inputs": [["스냅샷"], ["변경감지"]], "hints": [0, 1]}).
--   받아 줄 답을 넓힐 때 무엇을 적었는지 보는 근거다
-- point_results: BLANK는 줄마다 {point: 표시를 넣은 줄 그대로, included: 힌트 없이 모든 빈칸을 맞혔는지, comment: 빈 글}
-- 칸은 바꾸지 않는다. 두 제약만 넓힌다. 이미 있는 줄(AI, SELF)은 그대로 맞는다.
-- 복습 기록(review_check)의 kind는 그대로 EXPLAIN이다: "직접 답해 확인"이라는 뜻이고, 어떤 방식이었는지는 답의 method가 말한다
alter table explanation_answer
    drop constraint explanation_answer_method_check,
    drop constraint explanation_answer_check,
    add constraint explanation_answer_method_check check (method in ('AI', 'SELF', 'BLANK')),
    add constraint explanation_answer_check check ((method = 'SELF') = (answer_text is null));

-- 의견을 처리하며 바꾼 문장 (2026-12-21).
-- 답은 "무엇을 어떻게 바꿨다"를 글로 말해서, 운영자가 실제로 바뀐 것을 한눈에 보기 어렵다.
-- 바꾼 곳마다 전과 후의 문장을 남겨 운영 화면이 나란히 견줘 보여 준다. 에이전트가 처리 결과와 함께 보낸다 (feedback/FeedbackResultsController).
-- [{"where": "빈칸 1", "before": "...", "after": "..."}] 꼴이다. where는 없어도 된다. 처리한 의견에만 있고, 다시 열면 지운다
alter table feedback add column changes jsonb;
alter table feedback add constraint feedback_changes_check check (changes is null or status <> 'OPEN');

comment on column feedback.changes is '의견을 처리하며 바꾼 문장. [{where, before, after}]. 처리한 의견에만 있다';

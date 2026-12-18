-- 레슨이나 문제와 상관없이 보내는 의견 (2026-12-19). "나 > 의견 보내기"에서 갈래를 골라 적는다.
-- surface APP: 가리키는 레슨이 없다. 그래서 lesson_key와 target_text가 비어 있다
-- category: APP에서만 고르고, 꼭 하나를 고른다
--   SERVICE = 서비스 의견, LESSON_REQUEST = 레슨 요청, INTERVIEW = 면접에서 받은 질문
alter table feedback alter column lesson_key drop not null;
alter table feedback alter column target_text drop not null;

alter table feedback drop constraint feedback_surface_check;
alter table feedback add constraint feedback_surface_check
    check (surface in ('LESSON', 'LESSON_QUIZ', 'PROBLEM', 'BLANKS', 'EXPLAIN', 'CARD', 'APP'));

alter table feedback drop constraint feedback_category_check;
alter table feedback add constraint feedback_category_check
    check (category in ('WRONG', 'UNCLEAR', 'GRADING', 'SCREEN', 'OTHER', 'SERVICE', 'LESSON_REQUEST', 'INTERVIEW'));

-- 자리와 갈래, 자리와 고칠 곳이 어긋난 행은 넣을 수 없다
alter table feedback add constraint feedback_app_category_check
    check ((surface = 'APP') = (category in ('SERVICE', 'LESSON_REQUEST', 'INTERVIEW')));
alter table feedback add constraint feedback_app_target_check
    check ((surface = 'APP') = (lesson_key is null) and (surface = 'APP') = (target_text is null));

comment on table feedback is '학습자가 남긴 의견. 레슨 본문과 문제에 남긴 것은 고칠 곳의 키와 그때의 글을 함께 남긴다';
comment on column feedback.lesson_key is '주제/레슨 (예: dev/n-plus-1). 레슨과 상관없는 의견(surface APP)은 비어 있다';

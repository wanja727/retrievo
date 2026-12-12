-- 카드 복습에서 "다시 볼 카드"로 표시한 질문을 회원별로 남긴다 (2026-12-13).
-- 표시는 화면 안에서만 살아서 나가면 사라졌다. 어제 헷갈린 카드를 오늘 다시 모아 볼 수 없었고,
-- 기기에만 저장하면 PC에서 표시한 카드가 폰에서 보이지 않아서 서버에 둔다.
-- 표시는 켜고 끄는 책갈피다. 켜면 행을 만들고 끄면 지운다. 복습 일정(core_question_progress)은 바꾸지 않는다:
-- 스스로 매긴 표시는 채점보다 후하다.
-- 표 하나를 더하기만 한다.
-- 계정을 지우면 함께 지운다 (LearningDataDeletion)
create table card_mark (
    user_id          bigint      not null references users (id),
    core_question_id bigint      not null references core_question (id),
    marked_at        timestamptz not null,
    primary key (user_id, core_question_id)
);

comment on table card_mark is '카드 복습에서 다시 볼 카드로 표시한 질문. 표시를 끄면 행을 지운다';

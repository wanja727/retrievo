-- 하루 학습량을 회원이 고른다 (2026-12-13). 지금까지는 누구나 새 레슨 1개와 복습 20개였다.
-- 고르는 것은 하루에 배울 새 레슨 수 하나다. 복습 한도는 레슨 하나에 20개로 따라 정한다 (StudyPace):
-- 복습 수는 일정이 정하는 값이라 따로 고르게 하면 뜻이 없고, 레슨만 늘리고 한도를 두면 복습이 계속 밀린다.
-- 바꾼 날마다 한 줄을 남긴다. 그날부터 다음에 바꾸는 날 전까지 그 값이 쓰인다. 한 번도 바꾸지 않은 회원은 줄이 없고 1개다.
-- 지금 값 하나만 두지 않는 이유: 학습한 날의 표시("다 한 날")는 그날의 학습량으로 정하는데,
-- 지금 값으로 지난 날을 다시 따지면 학습량을 올린 순간 지난 날의 표시가 사라진다.
-- 표 하나를 더하기만 한다. 기존 표의 칸은 바꾸지 않는다.
-- 계정을 지우면 함께 지운다 (LearningDataDeletion)
create table study_pace (
    user_id      bigint      not null references users (id),
    service_date date        not null,
    lessons      smallint    not null check (lessons between 1 and 5),
    updated_at   timestamptz not null,
    primary key (user_id, service_date)
);

comment on table study_pace is '회원이 고른 하루 학습량. 바꾼 날마다 한 줄이고 그날부터 쓰인다';
comment on column study_pace.service_date is '이 값을 쓰기 시작한 서비스 날짜';
comment on column study_pace.lessons is '하루에 배울 새 레슨 수(1~5). 하루 복습 한도는 이 수에 20을 곱한 값이다';

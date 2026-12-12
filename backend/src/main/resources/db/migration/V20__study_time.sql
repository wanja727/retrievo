-- 날마다 학습한 시간을 회원별로 쌓는다 (2026-12-12). 기록 화면의 달력에 그 달의 합계를 보여 준다.
-- 지금까지는 답을 낸 시각만 있어서 레슨을 읽은 시간은 알 수 없었다. 추정하지 않고 화면이 잰 값을 받는다.
-- 화면은 레슨 본문, 복습, 카드 복습, 면접 대비를 보고 있고 조작이 이어지는 동안만 센다 (frontend lib/studyClock.ts).
-- 표 하나를 더하기만 한다. 이 표를 만들기 전의 날은 되살릴 수 없다.
-- seconds: 그 서비스 날짜(KST 04시 경계)에 학습한 시간의 합. 언제 무엇을 봤는지는 남기지 않는다
-- 계정을 지우면 함께 지운다 (LearningDataDeletion)
create table study_time (
    user_id      bigint not null references users (id),
    service_date date   not null,
    seconds      int    not null check (seconds between 0 and 86400),
    primary key (user_id, service_date)
);

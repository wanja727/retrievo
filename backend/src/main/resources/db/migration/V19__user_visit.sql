-- 앱을 연 날을 회원별로 남긴다 (2026-12-12). 화면에는 보여 주지 않고 운영 지표로만 쓴다.
-- 지금까지는 답을 낸 것만 저장해서, 사람들이 안 들어와서 끊기는지 들어왔다가 답을 내지 않고 나가서 끊기는지 가를 수 없었다.
-- 표 하나를 더하기만 한다. 이 표를 만들기 전의 날은 되살릴 수 없다.
-- service_date: 오늘 화면을 연 서비스 날짜(KST 04시 경계). 하루에 한 줄이고, 시각, IP, 기기는 남기지 않는다
-- 계정을 지우면 함께 지운다 (LearningDataDeletion)
create table user_visit (
    user_id      bigint not null references users (id),
    service_date date   not null,
    primary key (user_id, service_date)
);

-- 날마다 들어온 사람 수를 셀 때 쓴다
create index idx_user_visit_date on user_visit (service_date);

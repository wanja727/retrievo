-- 복습을 마친 사람에게 써 보니 어땠는지 물었다는 표시 (2026-12-19).
-- 때마다 한 번만 묻는다. 답하지 않고 지나가도 다시 묻지 않는다.
-- 물었다는 것만 남긴다: 언제 물었는지와 건너뛰었는지는 남기지 않는다. 적어 보낸 글은 feedback에 남는다.
-- 계정을 지우면 함께 지운다 (FeedbackDataDeletion)

-- moment: DAY3 = 첫 3일 복습을 마친 뒤, DAY18 = 레슨 하나를 18일 복습까지 마친 뒤
create table feedback_ask (
    user_id bigint      not null references users (id),
    moment  varchar(10) not null check (moment in ('DAY3', 'DAY18')),
    primary key (user_id, moment)
);

comment on table feedback_ask is '복습을 마친 화면에서 의견을 이미 물은 때. 때마다 한 번만 묻는다';

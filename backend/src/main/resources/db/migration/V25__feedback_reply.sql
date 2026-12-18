-- 의견을 보낸 사람에게 보여 줄 한 줄 답 (2026-12-18).
-- 의견을 보낸 사람은 반영됐는지 궁금해한다. 상태와 함께 "나 > 내가 보낸 의견"에서 본인에게만 보인다.
-- 답은 처리한 의견에만 있다. 다시 열면 답도 지운다: 확인하는 중이라면서 옛 답이 보이면 안 된다.
-- 답을 봤는지는 남기지 않는다. 새 답 표시는 브라우저가 기억한다 (frontend/src/lib/myFeedback.ts)
alter table feedback add column reply varchar(500);
alter table feedback add constraint feedback_reply_check check (reply is null or status <> 'OPEN');

comment on column feedback.reply is '의견을 보낸 사람에게 보여 줄 한 줄 답. 처리한 의견에만 있다';

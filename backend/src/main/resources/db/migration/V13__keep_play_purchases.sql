-- 계정을 지워도 스토어 결제로 생긴 이용권은 결제 기록으로 남긴다 (전자상거래법의 대금결제 기록 보관).
-- 그때 user_id를 비워 사람과의 연결을 끊는다. 운영자가 직접 준 이용권(MANUAL)은 결제가 아니라 지운다.
-- 계정을 지운 뒤 남은 줄은 5년이 지나면 지운다 (docs/deploy.md의 정리 쿼리)
alter table plan_grant alter column user_id drop not null;

-- 사람과 연결을 끊은 줄은 스토어 결제여야 한다
alter table plan_grant add constraint plan_grant_detached_is_play check (user_id is not null or source = 'PLAY');

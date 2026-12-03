-- 복습 알림을 받을 시각을 30분 단위로 고를 수 있게 한다 (예: 저녁 8시 30분).
-- 칸 하나를 더하기만 한다. 이미 있는 줄은 0분, 곧 지금까지와 같은 정각이 된다.
-- minute: 받을 시각의 분. 0 또는 30. hour와 함께 한국 시간이다
alter table reminder_setting
    add column minute smallint not null default 0 check (minute in (0, 30));

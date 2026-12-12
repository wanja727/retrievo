# 앱을 연 날의 기록 보기

로그인한 사람이 오늘 화면을 열면 그 서비스 날짜(KST 04시 경계)에 `user_visit` 표에 한 줄이 남는다. 하루에 한 줄이고 회원 번호와 날짜만 있다. 시각, IP, 기기는 남기지 않는다.

화면에는 보여 주지 않는다. 열기만 한 날은 학습한 날이 아니기 때문이다 (달력과 연속 학습은 답을 낸 날만 센다). 운영 지표로만 쓴다: 사람들이 안 들어와서 끊기는지, 들어왔다가 답을 내지 않고 나가서 끊기는지를 가른다.

- 2026-12-12에 만들었다. 그 전의 날은 기록이 없다
- 오늘 화면(`GET /api/me/home`)을 열 때만 남는다. 알림을 눌러 복습 화면으로 바로 들어온 날은 답을 낸 기록으로 보완한다 (아래 쿼리의 `union`)
- 계정을 지우면 함께 지운다
- PostHog의 방문 통계는 회원과 이어지지 않는 익명 기록이다. 이 표와 합치지 않는다

## 꺼내 보기

Supabase 대시보드의 SQL Editor에서 실행한다. 앱 테이블은 `retrievo` 스키마에 있다.

날마다 들어온 사람 가운데 답을 낸 사람의 수.

```sql
with seen as (
    select user_id, service_date from retrievo.user_visit
    union
    select user_id, service_date from retrievo.answer_submission
    union
    select user_id, service_date from retrievo.explanation_answer
), answered as (
    select user_id, service_date from retrievo.answer_submission
    union
    select user_id, service_date from retrievo.explanation_answer
)
select s.service_date,
       count(*) as visitors,
       count(a.user_id) as answered,
       round(100.0 * count(a.user_id) / count(*)) as answered_percent
from seen s
left join answered a on a.user_id = s.user_id and a.service_date = s.service_date
where s.service_date >= date '2026-12-12'
group by s.service_date
order by s.service_date desc;
```

최근 14일 동안 들어오기는 했지만 답을 한 번도 내지 않은 사람.

```sql
select v.user_id, count(*) as visit_days, max(v.service_date) as last_visit
from retrievo.user_visit v
where v.service_date > current_date - 14
  and not exists (select 1 from retrievo.answer_submission s
                  where s.user_id = v.user_id and s.service_date > current_date - 14)
  and not exists (select 1 from retrievo.explanation_answer e
                  where e.user_id = v.user_id and e.service_date > current_date - 14)
group by v.user_id
order by last_visit desc;
```

관리자 계정을 빼려면 운영 지표(`/admin`)가 쓰는 조건을 더한다 (`admin/AdminMetrics.java`).

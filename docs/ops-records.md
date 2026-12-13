# 운영 기록 꺼내 보기

화면에는 없고 DB에서 직접 꺼내 보는 기록 두 가지다. 쿼리는 Supabase 대시보드의 SQL Editor에서 실행한다. 앱 테이블은 `retrievo` 스키마에 있다.

- [학습자가 바로잡은 판정](#학습자가-바로잡은-판정-보기) (`point_override`): 고칠 포인트 문장과 넓힐 빈칸의 답을 찾는다
- [앱을 연 날](#앱을-연-날의-기록-보기) (`user_visit`): 안 들어와서 끊기는지, 들어왔다가 답을 내지 않아서 끊기는지를 가른다

## 학습자가 바로잡은 판정 보기

복습에서 질문에 직접 답하면 모델이 포인트마다 "말했어요"나 "빠졌어요"를 판정한다. 포인트 문장이 사실을 둘 이상 묶어 요구하면, 핵심을 맞게 말한 답도 "빠졌어요"로 떨어진다. 그래서 학습자는 결과 화면에서 빠졌다는 포인트를 "맞게 말했어요"라고 인정할 수 있다.

빈칸 채우기에서 틀렸다고 나온 줄을 "같은 뜻으로 적었어요"라고 인정한 것도 같은 표에 남는다 (그 답의 `explanation_answer.method`가 `BLANK`다). 이 기록은 그 빈칸이 받아 줄 답을 넓히는 자료다.

인정할 때마다 `point_override` 표에 한 행이 남는다. 같은 포인트가 여러 번 나오면 그 포인트 문장을 고칠 때다. 포인트 문장은 콘텐츠 저장소 dev-lessons의 문제 파일에 있다 (`docs/content-format.md`).

### 꺼내 보기

최근에 인정한 것부터 본다.

```sql
select created_at, user_id, question_key, point_index + 1 as point_no, point_text, answer_text, grader_comment
from retrievo.point_override
order by created_at desc;
```

어느 포인트가 자주 뒤집히는지 센다.

```sql
select question_key, point_index + 1 as point_no, point_text, count(*) as overrides, count(distinct user_id) as users
from retrievo.point_override
group by question_key, point_index, point_text
order by overrides desc;
```

### 칸의 뜻

| 칸 | 뜻 |
|---|---|
| `question_key` | 인정할 때의 주제/레슨/질문 키. 예) `dev/jpa-basics/q2`. dev-lessons의 문제 파일과 질문을 가리킨다 |
| `point_index` | 포인트의 자리. 0부터 센다. 위 SQL은 1을 더해 사람이 세는 번호로 보여 준다 |
| `point_text` | 답할 때의 포인트 문장. 포인트를 나중에 고쳐도 그때의 글이 남는다 |
| `answer_text` | 학습자의 답 |
| `grader_comment` | 채점 모델이 그 포인트에 단 코멘트 |
| `created_at` | 인정한 시각 |
| `explanation_answer_id` | 그 답의 기록(`explanation_answer`). 채점 모델, 다른 포인트의 판정을 함께 보려면 이 값으로 찾는다 |

### 알아 둘 것

- 인정을 되돌리면 그 행을 지운다. 잘못 누른 것은 자료가 아니기 때문이다. 표에 있는 행은 모두 지금도 인정된 상태다.
- 채점 모델의 판정은 고치지 않는다. `explanation_answer`의 `point_results`와 `passed`는 채점한 그대로 남는다.
- 인정으로 모든 포인트가 통과가 되면, 놓친 것으로 적힌 복습(`review_check`)을 통과로 바로잡고 일정도 처음부터 통과했을 때의 값으로 바꾼다. 바로잡기 전의 값은 `review_check_correction`에 남는다. 그래서 그 표에 행이 있는 복습은 학습자의 인정으로 통과한 복습이다.
- 스스로 체크한 답(`method = 'SELF'`)에는 바로잡을 판정이 없어서 인정할 수 없다.

## 앱을 연 날의 기록 보기

로그인한 사람이 오늘 화면을 열면 그 서비스 날짜(KST 04시 경계)에 `user_visit` 표에 한 줄이 남는다. 하루에 한 줄이고 회원 번호와 날짜만 있다. 시각, IP, 기기는 남기지 않는다.

화면에는 보여 주지 않는다. 열기만 한 날은 학습한 날이 아니기 때문이다 (달력과 연속 학습은 답을 낸 날만 센다). 운영 지표로만 쓴다: 사람들이 안 들어와서 끊기는지, 들어왔다가 답을 내지 않고 나가서 끊기는지를 가른다.

- 2026-12-12에 만들었다. 그 전의 날은 기록이 없다
- 오늘 화면(`GET /api/me/home`)을 열 때만 남는다. 알림을 눌러 복습 화면으로 바로 들어온 날은 답을 낸 기록으로 보완한다 (아래 쿼리의 `union`)
- 계정을 지우면 함께 지운다
- PostHog의 방문 통계는 회원과 이어지지 않는 익명 기록이다. 이 표와 합치지 않는다

### 꺼내 보기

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

# 운영 기록 꺼내 보기

화면에는 없고 DB에서 직접 꺼내 보는 기록 두 가지와, 운영 화면에서 꺼내는 학습자의 의견이다. 쿼리는 Supabase 대시보드의 SQL Editor에서 실행한다. 앱 테이블은 `retrievo` 스키마에 있다.

- [학습자가 바로잡은 판정](#학습자가-바로잡은-판정-보기) (`point_override`): 2026-12-18에 없앤 기능의 남은 기록. 새로 쌓이지 않는다
- [앱을 연 날](#앱을-연-날의-기록-보기) (`user_visit`): 안 들어와서 끊기는지, 들어왔다가 답을 내지 않아서 끊기는지를 가른다
- [학습자가 남긴 의견](#학습자가-남긴-의견을-작업-요청으로-넘기기) (`feedback`): 틀린 내용, 어려운 설명, 이상한 채점을 찾아 고친다. 이것은 운영 화면(`/admin/feedback`)에서 본다

## 학습자가 바로잡은 판정 보기

**이 기능은 2026-12-18에 없앴다.** 학습자가 결과 화면에서 빠졌다는 포인트를 "맞게 말했어요"로, 빈칸에서 틀렸다는 줄을 "같은 뜻으로 적었어요"로 뒤집던 버튼과 API를 뺐다. 판정이 뒤집힌다는 것은 결국 포인트 문장이나 빈칸의 답이 잘못됐다는 뜻이고, 그 말은 의견 보내기(`/admin/feedback`)로 받아 콘텐츠를 고치면 된다. 같은 일을 하는 길을 둘 두지 않는다.

`point_override`와 `review_check_correction` 표는 지우지 않았다. 그때까지 쌓인 기록이 남아 있고 새로 쌓이지 않는다. 그 기록으로 통과가 된 복습과 일정은 그대로다. 다만 지난 답을 다시 불러올 때의 판정은 채점한 그대로 보인다. 계정을 지우면 이 기록도 함께 지운다. 표를 지우는 것은 DB를 바꾸는 일이라 따로 정한다.

남은 기록에서 같은 포인트가 여러 번 나오면 그 포인트 문장을 고칠 때다. 포인트 문장은 콘텐츠 저장소 dev-lessons의 문제 파일에 있다 (`docs/content-format.md`). 빈칸 답의 기록은 그 답의 `explanation_answer.method`가 `BLANK`다.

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

- 되돌린 인정은 그때 행을 지웠다. 표에 있는 행은 모두 없앨 때까지 인정된 상태였던 것이다.
- 채점 모델의 판정은 고치지 않았다. `explanation_answer`의 `point_results`와 `passed`는 채점한 그대로다.
- 인정으로 모든 포인트가 통과가 된 복습은 `review_check`가 통과로 바뀌어 있고, 바꾸기 전의 값이 `review_check_correction`에 있다.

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

## 학습자가 남긴 의견을 작업 요청으로 넘기기

로그인한 학습자는 레슨 본문과 모든 문제에서 의견을 남길 수 있다 (2026-12-17).

- 레슨 본문: 구역(먼저 예측해 보기, 질문마다, 실무에서는, 보지 않고 답하기)과 확인 문제 아래의 "의견 보내기"
- 레슨 본문의 글을 끌어서 고르면 고른 글 아래에 뜨는 "의견 보내기". 고른 글이 `context`의 "고른 글"에 남는다(300자까지, 넘으면 앞부분). 틀렸다는 문장을 콘텐츠 저장소에서 그대로 검색해 찾으면 된다. 머리말처럼 구역 밖에서 고른 글은 `section`이 비어 있다
- 문제 화면(보기를 고르는 문제, 빈칸 채우기, 말이나 글로 답하기, 카드 복습): 문제 내용 아래의 "이 문제에 의견 보내기"(카드는 "이 카드에 의견 보내기"). 누르면 그 자리에서 적는 칸이 펼쳐진다

의견마다 `feedback` 표에 한 행이 남는다. 화면은 보고 있던 것의 번호만 보내고, 고칠 곳의 키와 그때의 글은 서버가 찾아 함께 남긴다 (`feedback/Feedbacks.java`). 그래서 행 하나만 보고도 dev-lessons의 어느 파일의 무엇을 고칠지 알 수 있다.

### 넘기는 순서

1. `/admin/feedback`을 연다. 아직 보지 않은 의견이 고칠 곳마다 묶여 있다
   - 묶음의 "지금의 문제 열어 보기"를 누르면 그 문제가 학습자가 보는 화면으로 열린다 (`/admin/content`). 의견을 남긴 화면과 같은 방식으로 열린다: 문제 풀이, 빈칸 채우기, 말로 답하기, 카드. 레슨 본문의 의견은 레슨의 그 구역이 열린다. 풀어 봐도 기록에 남지 않는다. 이미 고친 문제라면 지금의 글이 열리므로, 묶음에 적힌 그때의 글과 견줘 본다. 키를 바꿨거나 지운 문제는 없다고 알린다
2. "작업 요청으로 복사"를 눌러 나온 글을 에이전트에게 그대로 넘긴다 (묶음 하나만 복사할 수도 있다). 글에는 묶음마다 고칠 곳, 그때의 문제 글, 의견 번호, 학습자의 글, 그때의 답과 판정이 들어 있다 (`frontend/src/lib/feedback.ts`의 `workRequest`)
3. 에이전트가 의견 번호마다 반영했는지를 표로 돌려준다. 그 표를 보고 의견마다 "반영했어요"나 "반영하지 않아요"를 누른다. 잘못 눌렀으면 "처리한 의견"에서 다시 연다

### 칸의 뜻

| 칸 | 뜻 |
|---|---|
| `surface` | 의견을 적은 자리. `LESSON` 레슨 본문의 구역, `LESSON_QUIZ` 본문 안의 문제, `PROBLEM` 보기를 고르는 문제, `BLANKS` 빈칸 채우기, `EXPLAIN` 말이나 글로 답하기, `CARD` 카드 복습 |
| `category` | 학습자가 고른 갈래. `WRONG` 내용이 틀렸어요, `UNCLEAR` 이해하기 어려워요, `GRADING` 채점이 이상해요, `SCREEN` 화면이 불편해요. 고르지 않으면 `OTHER` |
| `lesson_key` | 주제/레슨. 예) `dev/n-plus-1`. 앱에 아직 가져오지 않은 레슨의 본문에 남긴 의견은 레슨 키만 남는다 |
| `section` | 레슨 페이지의 구역 id. 예) `predict`, `q2`, `practice`, `recall`. 문제에 남긴 의견은 그 문제의 근거가 되는 질문의 구역 |
| `question_key` | 주제/레슨/문제. 문제 파일의 `questions[].key`. 보기를 고르는 문제에 남긴 의견에만 있다 |
| `core_question_key` | 주제/레슨/질문. 문제 파일의 `coreQuestions[].key` |
| `question_version_id` | 그때 본 문제의 버전. 문제를 고친 뒤에 온 의견인지 가릴 때 쓴다 |
| `target_text` | 그때의 문제나 질문의 글. 레슨 본문은 레슨 제목 |
| `message` | 학습자가 적은 글 |
| `context` | 화면이 함께 보낸 그때의 상황(JSON). 내 답, 판정, 포인트별 판정, 모범 답 같은 것 |
| `status`, `resolved_at` | `OPEN` 아직 보지 않음, `DONE` 반영함, `DISMISSED` 반영하지 않음. 운영 화면에서 바꾼 시각 |

### 알아 둘 것

- 한 사람이 하루에 30건까지 보낼 수 있다. 로그인하지 않은 사람은 보낼 수 없고 버튼도 보이지 않는다
- 운영 화면에는 누가 썼는지 보이지 않는다. 고치는 데 필요하지 않기 때문이다. 표에는 `user_id`가 있다
- 계정을 지우면 그 사람이 남긴 의견도 함께 지운다 (`FeedbackDataDeletion`). 반영하기 전에 사라질 수 있다
- 운영 화면은 최근 300건까지만 받는다. 더 오래된 것은 SQL로 본다

자주 의견이 달리는 곳부터 본다.

```sql
select coalesce(question_key, core_question_key, lesson_key || '#' || coalesce(section, '')) as target,
       count(*) as feedbacks, count(distinct user_id) as users, max(created_at) as last_at
from retrievo.feedback
where status = 'OPEN'
group by 1
order by feedbacks desc, last_at desc;
```

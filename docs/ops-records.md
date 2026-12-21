# 운영 기록 꺼내 보기

화면에는 없고 DB에서 직접 꺼내 보는 기록과, 운영 화면에서 꺼내는 학습자의 의견이다. 쿼리는 Supabase 대시보드의 SQL Editor에서 실행한다. 앱 테이블은 `retrievo` 스키마에 있다.

- [앱을 연 날](#앱을-연-날의-기록-보기) (`user_visit`): 안 들어와서 끊기는지, 들어왔다가 답을 내지 않아서 끊기는지를 가른다
- [학습자가 남긴 의견](#학습자가-남긴-의견을-작업-요청으로-넘기기) (`feedback`): 틀린 내용, 어려운 설명, 이상한 채점을 찾아 고친다. 이것은 운영 화면(`/admin/feedback`)에서 본다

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

"의견 보내기" 화면(넓은 화면의 왼쪽 메뉴 아래, 좁은 화면의 오늘 화면 오른쪽 위, "나" 화면)에서는 레슨과 상관없는 의견을 갈래를 골라 보낸다 (2026-12-19): 서비스 의견, 레슨 추가 요청, 면접에서 받은 질문. 운영 화면에서는 갈래마다 묶인다. 작업 요청 글은 레슨 요청과 면접 질문을 바로 만들지 말고 넣을지부터 제안하라고 적는다.

복습을 마친 화면에서 먼저 묻기도 한다 (2026-12-19): 첫 3일 복습 뒤와 레슨 하나를 졸업한 뒤, 때마다 한 번이다. 적은 글은 서비스 의견으로 들어오고 `context`의 "물은 때"로 가려낸다. 이미 물은 사람은 `feedback_ask`에 남는다.

의견마다 `feedback` 표에 한 행이 남는다. 화면은 보고 있던 것의 번호만 보내고, 고칠 곳의 키와 그때의 글은 서버가 찾아 함께 남긴다 (`feedback/Feedbacks.java`). 그래서 행 하나만 보고도 dev-lessons의 어느 파일의 무엇을 고칠지 알 수 있다.

### 넘기는 순서

1. `/admin/feedback`을 연다. 한 줄에 의견 하나가 있고, 학습자의 글 아래에 운영자의 답이 붙어 있다. 상태(처리 전, 처리함, 전체)와 갈래로 거르고 30건씩 페이지로 넘긴다
   - 줄을 누르면 전체 글과 답이 펼쳐진다. "자세히"에 고칠 곳, 그때의 글, 그때의 상황이 있다. 그 안의 "지금의 문제 열어 보기"를 누르면 그 문제가 학습자가 보는 화면으로 열린다 (`/admin/content`). 의견을 남긴 화면과 같은 방식으로 열린다: 문제 풀이, 빈칸 채우기, 말로 답하기, 카드. 레슨 본문의 의견은 레슨의 그 구역이 열린다. 풀어 봐도 기록에 남지 않는다. 이미 고친 문제라면 지금의 글이 열리므로, 묶음에 적힌 그때의 글과 견줘 본다. 키를 바꿨거나 지운 문제는 없다고 알린다
2. "처리 전 N건 작업 요청으로 복사"를 눌러 나온 글을 에이전트에게 그대로 넘긴다 (갈래를 고르면 그 갈래만, 한 번에 300건까지). 글에서는 고칠 곳마다 묶인다. 글에는 묶음마다 고칠 곳, 그때의 문제 글, 의견 번호, 학습자의 글, 그때의 답과 판정이 들어 있다 (`frontend/src/lib/feedback.ts`의 `workRequest`)
3. 에이전트가 고친 것을 배포한 뒤, 의견마다 상태와 보낸 사람에게 보여 줄 한 줄 답을 [서버에 보내고](#처리-결과-보내기) 같은 내용을 표로 돌려준다. 손으로 하려면 운영 화면에서 답을 적고 "반영했어요"나 "반영하지 않아요"를 누른다. 답은 비워도 되고, 나중에 줄을 펼쳐 달거나 고칠 수 있다. 보낸 사람은 "나 > 내가 보낸 의견"에서 상태와 답을 본다. 잘못 눌렀으면 펼쳐서 다시 연다

### 처리 결과 보내기

운영 화면을 열지 않고 의견의 상태와 답을 바꾼다 (2026-12-20). GitHub Actions의 `Feedback results` 작업이 운영 서버의 `POST /api/feedback/results`를 부른다. 이 저장소에 쓰기 권한이 있는 `gh` 로그인만 있으면 되고, 따로 보관할 키는 없다.

1. 고친 것이 운영에 배포됐는지 먼저 확인한다. 답은 보내자마자 학습자에게 보인다
2. 보낼 내용을 UTF-8 파일 `results.json`에 적는다. `status`는 `DONE` 반영함, `DISMISSED` 반영하지 않음, `OPEN` 다시 열기다. `reply`는 500자까지이고 없어도 된다. `changes`에는 고친 곳마다 고치기 전과 뒤의 문장을 적는다(없어도 된다). 운영 화면이 두 칸에 나란히 놓고 지운 말과 넣은 말을 표시한다. `where`는 어디인지 적는 짧은 이름이고 없어도 된다. 문장은 파일의 문법(`{답|다른 답}`)이 아니라 학습자가 보는 글로 적는다

   ```json
   [{ "id": 8, "status": "DONE", "reply": "\"구멍으로 남아요\"를 \"빈 번호가 생겨요\"로 바꿨어요.",
      "changes": [{ "where": "빈칸 1", "before": "번호는 돌아오지 않고 구멍으로 남아요", "after": "받은 번호는 롤백해도 돌아오지 않아서 id 중간에 빈 번호가 생겨요" }] }]
   ```

3. 작업을 실행하고 결과를 본다. 성공하면 바꾼 수가 `{"applied":1}`처럼 나온다

   ```bash
   python -c "import json;print(json.dumps({'results':open('results.json',encoding='utf-8').read()}))" | gh workflow run feedback-results.yml --ref main --json
   gh run list --workflow feedback-results.yml -L 1
   ```

- 없는 번호나 잘못된 값이 하나라도 있으면 아무것도 바꾸지 않는다
- 이미 처리한 의견에 다시 보내면 상태와 답을 덮어쓴다. 답을 고칠 때도 이렇게 한다. `reply`나 `changes`를 빼고 보내면 있던 것이 지워진다
- 이 통로로 의견의 내용을 읽을 수는 없다. 의견은 운영 화면에서 복사한다
- 저장소가 공개라 실행 기록도 공개다. 답은 기록에 남기지 않고 바꾼 수만 남긴다
- 서버는 GitHub이 작업에 주는 토큰의 서명과, main의 이 작업 파일이 실행했는지를 확인한다 (`feedback/GitHubFeedbackResultsCaller.java`). 결과가 401이면 서버 로그의 "의견의 처리 결과를 보낸 쪽의 토큰을 확인하지 못했다"를 본다

### 칸의 뜻

| 칸 | 뜻 |
|---|---|
| `surface` | 의견을 적은 자리. `LESSON` 레슨 본문의 구역, `LESSON_QUIZ` 본문 안의 문제, `PROBLEM` 보기를 고르는 문제, `BLANKS` 빈칸 채우기, `EXPLAIN` 말이나 글로 답하기, `CARD` 카드 복습, `APP` 레슨과 상관없이 "나 > 의견 보내기" |
| `category` | 학습자가 고른 갈래. `WRONG` 내용이 틀렸어요, `UNCLEAR` 이해하기 어려워요, `GRADING` 채점이 이상해요, `SCREEN` 화면에 문제가 있어요. 고르지 않으면 `OTHER`. `APP`에서는 `SERVICE` 서비스 의견, `LESSON_REQUEST` 레슨 요청, `INTERVIEW` 면접에서 받은 질문 가운데 꼭 하나다 |
| `lesson_key` | 주제/레슨. 예) `dev/n-plus-1`. 앱에 아직 가져오지 않은 레슨의 본문에 남긴 의견은 레슨 키만 남는다. `APP`은 비어 있다 |
| `section` | 레슨 페이지의 구역 id. 예) `predict`, `q2`, `practice`, `recall`. 문제에 남긴 의견은 그 문제의 근거가 되는 질문의 구역 |
| `question_key` | 주제/레슨/문제. 문제 파일의 `questions[].key`. 보기를 고르는 문제에 남긴 의견에만 있다 |
| `core_question_key` | 주제/레슨/질문. 문제 파일의 `coreQuestions[].key` |
| `question_version_id` | 그때 본 문제의 버전. 문제를 고친 뒤에 온 의견인지 가릴 때 쓴다 |
| `target_text` | 그때의 문제나 질문의 글. 레슨 본문은 레슨 제목. `APP`은 비어 있다 |
| `message` | 학습자가 적은 글 |
| `context` | 화면이 함께 보낸 그때의 상황(JSON). 내 답, 판정, 포인트별 판정, 모범 답 같은 것 |
| `status`, `resolved_at` | `OPEN` 아직 보지 않음, `DONE` 반영함, `DISMISSED` 반영하지 않음. 상태를 바꾼 시각 |
| `reply` | 보낸 사람에게 보여 줄 한 줄 답. 처리한 의견에만 있고, 다시 열면 지워진다 |
| `changes` | 처리하며 바꾼 문장(JSON). `[{where, before, after}]`. 처리 결과와 함께 들어오고 운영 화면에만 보인다. 다시 열면 지워진다 |

### 알아 둘 것

- 한 사람이 하루에 30건까지 보낼 수 있다. 로그인하지 않은 사람은 보낼 수 없고 버튼도 보이지 않는다
- 운영 화면에는 누가 썼는지 보이지 않는다. 고치는 데 필요하지 않기 때문이다. 표에는 `user_id`가 있다
- 계정을 지우면 그 사람이 남긴 의견도 함께 지운다 (`FeedbackDataDeletion`). 반영하기 전에 사라질 수 있다
- 운영 화면은 30건씩 페이지로 나눠 모든 의견을 본다 (2026-12-21. 전에는 최근 300건까지만 받았다)

자주 의견이 달리는 곳부터 본다.

```sql
select coalesce(question_key, core_question_key, lesson_key || '#' || coalesce(section, '')) as target,
       count(*) as feedbacks, count(distinct user_id) as users, max(created_at) as last_at
from retrievo.feedback
where status = 'OPEN'
group by 1
order by feedbacks desc, last_at desc;
```

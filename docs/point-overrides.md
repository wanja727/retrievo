# 학습자가 바로잡은 판정 보기

복습에서 질문에 직접 답하면 모델이 포인트마다 "말했어요"나 "빠졌어요"를 판정한다. 포인트 문장이 사실을 둘 이상 묶어 요구하면, 핵심을 맞게 말한 답도 "빠졌어요"로 떨어진다. 그래서 학습자는 결과 화면에서 빠졌다는 포인트를 "맞게 말했어요"라고 인정할 수 있다.

인정할 때마다 `point_override` 표에 한 행이 남는다. 같은 포인트가 여러 번 나오면 그 포인트 문장을 고칠 때다. 포인트 문장은 콘텐츠 저장소 dev-lessons의 문제 파일에 있다 (`docs/content-format.md`).

## 꺼내 보기

Supabase 대시보드의 SQL Editor에서 실행한다. 앱 테이블은 `retrievo` 스키마에 있다.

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

## 칸의 뜻

| 칸 | 뜻 |
|---|---|
| `question_key` | 인정할 때의 주제/레슨/질문 키. 예) `dev/jpa-basics/q2`. dev-lessons의 문제 파일과 질문을 가리킨다 |
| `point_index` | 포인트의 자리. 0부터 센다. 위 SQL은 1을 더해 사람이 세는 번호로 보여 준다 |
| `point_text` | 답할 때의 포인트 문장. 포인트를 나중에 고쳐도 그때의 글이 남는다 |
| `answer_text` | 학습자의 답 |
| `grader_comment` | 채점 모델이 그 포인트에 단 코멘트 |
| `created_at` | 인정한 시각 |
| `explanation_answer_id` | 그 답의 기록(`explanation_answer`). 채점 모델, 다른 포인트의 판정을 함께 보려면 이 값으로 찾는다 |

## 알아 둘 것

- 인정을 되돌리면 그 행을 지운다. 잘못 누른 것은 자료가 아니기 때문이다. 표에 있는 행은 모두 지금도 인정된 상태다.
- 채점 모델의 판정은 고치지 않는다. `explanation_answer`의 `point_results`와 `passed`는 채점한 그대로 남는다.
- 인정으로 모든 포인트가 통과가 되면, 놓친 것으로 적힌 복습(`review_check`)을 통과로 바로잡고 일정도 처음부터 통과했을 때의 값으로 바꾼다. 바로잡기 전의 값은 `review_check_correction`에 남는다. 그래서 그 표에 행이 있는 복습은 학습자의 인정으로 통과한 복습이다.
- 스스로 체크한 답(`method = 'SELF'`)에는 바로잡을 판정이 없어서 인정할 수 없다.

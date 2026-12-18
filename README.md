# Retrievo 🧠

> **"꺼낼수록 쌓이는 지식"** — 인출 연습과 간격 반복으로 개발자 면접 개념을 오래 기억하게 하는 학습 앱

AI에게 물으면 답은 바로 나오지만, 쉽게 얻은 답은 쉽게 잊힙니다. Retrievo(리트리보)는 **답을 먼저
떠올리게 하고(인출 연습)**, **잊을 때쯤 다시 묻는(간격 반복)** 학습 앱입니다. 레슨을 배운 날부터
1일 · 3일 · 7일 · 18일 뒤에 **빈칸 채우기**로 다시 확인합니다. 면접 전에는 카드로 빠르게
훑거나 **면접 질문에 직접 말로 설명**해 볼 수 있고, 설명한 답은 AI(Claude)가 핵심 포인트별로 채점합니다.

- 서비스: https://retrievo.kr (모바일 웹 · 홈 화면에 앱으로 설치 가능)
- 콘텐츠: [dev-lessons](https://github.com/wanja727/dev-lessons) — 테스트로 검증한 레슨 147개 · 문제 1,523개

<p>
  <img align="top" width="200" alt="오늘" src="docs/readme/today.jpg" />
  <img align="top" width="200" alt="레슨" src="docs/readme/lesson-predict.jpg" />
  <img align="top" width="200" alt="설명형 채점 결과" src="docs/readme/explain-result.jpg" />
  <img align="top" width="200" alt="기록" src="docs/readme/report.jpg" />
</p>

---

## 📌 개요

| 항목 | 내용 |
|---|---|
| **제작 배경** | 면접 개념을 "읽고 끝내는" 공부 대신, 인지심리학 연구로 효과가 입증된 인출 연습 · 간격 반복을 개발 공부에 적용하기 위해 제작 |
| **개발 기간** | 2026.11.17 ~ 진행 중 (11.20 운영 배포, 총 204 커밋) |
| **콘텐츠 규모** | 레슨 147개 · 핵심 질문 598개 · 문제 1,523개 · 채점 포인트 1,179개 · 빈칸 문장 1,511줄 · 용어 카드 692장 |
| **역할** | 기획 · 디자인 · 백엔드 · 프론트엔드 · 인프라 · 운영 1인 (AI 에이전트와 협업) |
| **배포** | Vercel(프론트) + Google Cloud Run 서울(백엔드) + Supabase 서울(PostgreSQL) |

---

## 🛠️ 기술 스택

**Backend**
- Java 21, Spring Boot 3.5 (Web, Validation, Data JPA, OAuth2 Client), **모듈러 모놀리스**
- PostgreSQL + Flyway (마이그레이션 V1~V22), Spring Session JDBC
- **Anthropic Java SDK** — Claude Haiku로 설명형 답 채점 (구조화 출력)
- **웹 푸시**(VAPID, RFC 8291 암호화 직접 구현)로 복습 알림, Google Play 결제 확인(꺼 둠)
- 테스트: JUnit 5, **Testcontainers**(PostgreSQL), 직접 만든 채점 품질 측정 도구(`gradeEval`)

**Frontend**
- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- 외부 UI 라이브러리 없이 직접 구현 · Web Speech API(음성 답변) · PWA(service worker는 알림만 맡음)
- Vitest, 백엔드 없이 도는 목 API 모드, PostHog(쿠키 없는 익명 방문 통계)

**Infra / CI·CD**
- Cloud Run (최소 0대 · 최대 1대), Artifact Registry, Secret Manager, Cloud Scheduler
- GitHub Actions — 테스트 · 콘텐츠 검사 통과 시 배포, Workload Identity Federation(키 파일 없는 배포 인증)

---

## ✨ 주요 기능

### 1. 레슨 — 답을 먼저 내야 해설이 열린다

레슨 본문은 콘텐츠 저장소(dev-lessons)의 자료로 빌드 때 정적 페이지(`/lessons/[slug]`)를 만들어 로그인 없이도 읽을 수 있고,
다 읽으면 핵심 질문마다 문제를 하나씩 풉니다. 로그인하지 않았으면 채점만 하고 로그인을 권하며,
로그인하면 방금 푼 답을 그대로 이어받습니다.
**답을 내기 전에는 정답과 해설을 보여 주지 않고**, 틀린 문제는 다른 문제를 푼 뒤 맞힐 때까지
다시 묻습니다. 문제는 객관식 · OX · 코드 결과 예측 · 줄 고르기(버그 찾기) 네 유형입니다.

<p>
  <img align="top" width="200" alt="레슨 본문" src="docs/readme/lesson.jpg" />
  <img align="top" width="200" alt="문제 풀이" src="docs/readme/solve.jpg" />
  <img align="top" width="200" alt="정답과 해설" src="docs/readme/result.jpg" />
</p>

### 2. 핵심 질문 단위 복습 — 1 · 3 · 7 · 18일

배운 핵심 질문을 **1일 · 3일 · 7일 · 18일 뒤에** 다시 묻고, 네 번째 확인을 통과하면 졸업합니다.
확인은 **질문의 답 문장에서 핵심 낱말을 직접 적는 빈칸 채우기**입니다. 놓친 질문은 한 바퀴를
다 돈 뒤 모아서 맞힐 때까지 다시 묻습니다. 질문에 다 답하면 오늘 통과한 질문의 안 푼 문제를
**적용 문제**로 하루 3개까지 냅니다. 연습이라 복습 일정은 바뀌지 않고 건너뛸 수 있습니다.

- 빈칸은 정해 둔 답과 같은지만 봐서 **바로 끝나고 판정이 늘 같습니다.** 화면이 적는 동안 맞은 칸을 알려 주고, 일정에 반영하는 판정은 서버가 다시 합니다
- 힌트는 초성 → 첫 글자 → 정답 세 단계. 첫 힌트까지는 보고 맞혀도 통과이고, 졸업 확인만 힌트 없이 맞혀야 합니다
- 하루에 배울 레슨 수(1~5개)를 고르면 하루 복습 한도가 따라 정해지고, 한도를 넘겨 내일로 밀린 복습은 원하면 그날 더 할 수 있습니다

<p>
  <img align="top" width="200" alt="오늘 할 일" src="docs/readme/today.jpg" />
  <img align="top" width="200" alt="기억률과 과정별 진행도" src="docs/readme/today-progress.jpg" />
  <img align="top" width="200" alt="레슨 목록과 다음 확인" src="docs/readme/lessons.jpg" />
</p>

### 3. 면접 대비 — 말로 설명하면 AI가 포인트별로 채점

배운 질문에서 과정과 개수를 골라 면접처럼 답해 봅니다. **글 · 음성 · 머릿속으로 답하고 스스로 체크** 중에 고르고, 답을 내면 핵심
포인트마다 "말했어요 / 빠졌어요" 판정과 한 줄 코멘트가 나오고, 모범 답이 함께 펼쳐집니다.
판정이 이상하면 그 자리에서 **의견 보내기**로 알릴 수 있고, 그 의견은
포인트 문장을 고치는 근거가 됩니다. 연습이라 복습 일정은 바꾸지 않습니다.

<p>
  <img align="top" width="200" alt="설명형 답변 입력" src="docs/readme/explain.jpg" />
  <img align="top" width="200" alt="포인트별 판정" src="docs/readme/explain-result.jpg" />
</p>

> 위 두 장은 화면 예시를 위해 목 API로 찍었습니다. 운영에서는 Claude가 포인트마다 판정하고 코멘트를 씁니다.

### 4. 카드 복습 — 질문만 보고 떠올린 뒤 뒤집기

배운 핵심 질문을 실물 카드 더미처럼 한 장씩 넘겨 봅니다. 앞면에는 질문만 있고, 답을 떠올린 뒤 눌러야
뒷면이 보입니다. "최근에 놓친 질문", "최근에 배운 레슨", "다시 볼 카드" 모음으로 고르고, 헷갈린 카드는
책갈피처럼 표시해 두면 다른 기기에서도 모아 볼 수 있습니다. 스스로 매긴 표시는 채점보다 후해서
**복습 일정에는 반영하지 않습니다.**

### 5. 그 외

- **기록** — 학습한 날 달력과 학습 시간, 간격별 통과율(기억 곡선), 과정별 기억률
- **복습 알림** — 복습할 질문이 있고 아직 하지 않은 날에만 하루 한 번(웹 푸시). 받는 시각은 30분 단위로 고름
- **찾아보기** — 레슨에 나온 용어 카드 692장을 낱말이나 문장으로 검색
- **로그인 없이 둘러보기** — 레슨 읽기와 당일 문제에는 로그인 벽이 없고, 메뉴 화면도 예시로 미리 볼 수 있음
- **학습 원리** — 앱이 따르는 원리 8가지와 근거 논문(Rawson & Dunlosky, Cepeda 2008 등)
- **카카오 · Google · 네이버 로그인** — 비밀번호를 저장하지 않고 닉네임(Google은 이름)만 받음. 계정 삭제는 앱 안에서
- **PWA · 넓은 화면** — 홈 화면에 설치(아이콘은 이미지 파일 없이 코드로 생성), PC에서는 왼쪽 메뉴와 키보드로 풀기
- **운영 지표(`/admin`)** — 가입자, DAU/WAU, 재방문, 채점 비용과 실패를 읽기 전용으로

---

## 🧭 구현 과정에서 신경 쓴 점

### 1. LLM 채점을 "측정 가능한 기능"으로 만들기 — 포인트 판정 일치 99.6~99.8%

AI 채점은 바르게 답했는데 떨어뜨리는 순간 학습자의 신뢰를 잃습니다. 그래서 프롬프트를 감으로
고치지 않고, **정답 판정이 정해진 답 세트로 정확도를 재는 도구부터** 만들었습니다.

**측정 도구 `gradeEval`** — 10개 과정, 핵심 질문 565개에 대해 사람이 포인트별 정답을 정해 둔 답
2,270개(좋은 답 · 부분 답 · 틀린 답 · 짧은 정답 · 특수 답)를 실제 모델로 채점해, 포인트 판정
일치율 · 잘못 통과 / 잘못 탈락 · 응답 시간 p50/p90 · 비용을 보고합니다. 특수 답에는 지시문을 섞은
답(프롬프트 인젝션), "모르겠어요", 음성 받아쓰기 오류가 들어 있습니다.

**모델 선택도 숫자로** — 첫 측정에서 Haiku는 219/220(답당 0.42원), Sonnet은 220/220(7.28원)이었습니다.
정확도 차이가 작아 **17배 저렴한 Haiku**를 골랐습니다.

| 측정 | 결과 | 원인과 조치 |
|---|---|---|
| 프롬프트에 기준 추가 | 효과 없음 → 되돌림 | 원인은 프롬프트가 아니라 **포인트 문장**이라고 판단 |
| 전체 1,697개 | 일치 **97.4%**, 잘못 탈락 84 | 75개가 포인트 끝 괄호 속 덧붙임 때문. 프롬프트에 글로 지시해도 지켜지지 않아 **괄호를 코드로 분리** |
| 분리 후 재측정 | **99.7%** | — |
| 짧은 정답 565개 추가 | 포인트 4,327 / 4,336 = **99.8%** | p50 1.95초, 답당 약 0.51원 |
| 포인트 1,129개 전수 점검 | **99.6%**, 틀린 답 691개 중 687개 탈락 | 어긋난 질문을 3회 재측정 → 계속 어긋난 것은 3개뿐, 나머지는 실행마다 흔들리는 판정 |

포인트 끝의 괄호는 모델에게 "말하지 않아도 되는 것"과 "조건"으로 나눠 보냅니다.

```java
// grading/GradingPrompt.java — "본문 (덧붙임) (~라고 말하면 돼요)"를 세 칸으로 나눈다
static Parts split(String point) {
    String must = point.strip();
    List<String> optional = new ArrayList<>();
    List<String> condition = new ArrayList<>();
    while (true) {
        Matcher m = TRAILING.matcher(must);
        if (!m.matches()) break;
        String inside = m.group(2).strip();
        if (inside.isEmpty()) break;
        (inside.endsWith("말하면 돼요") ? condition : optional).add(0, inside);
        must = m.group(1).strip();
    }
    return new Parts(must, optional, condition);
}
```

**운영 안전장치**
- **구조화 출력**으로 응답 형식을 고정하고, 포인트 번호가 빠지거나 겹치면 1회만 재시도 (1,697번 중 3번 발생)
- **프롬프트 인젝션 방어** — 답 안의 지시는 무시하도록 하고, 답에 든 태그는 지우고, 1,000자에서 자름
- **장애 시 흐름 유지** — 키가 없거나 실패하면 503, 요금제별 하루 채점 한도를 넘으면 429를 주고 화면은 "스스로 체크"로 넘어감. 실패와 한도 초과는 표에 남겨 운영 지표에서 봄
- **모델 호출 중에는 DB 트랜잭션을 잡지 않음** — 20초까지 걸릴 수 있는 외부 호출이 커넥션을 붙들지 않게
- 채점기는 `AnswerGrader` 인터페이스 뒤에 두어 테스트에서는 `FakeAnswerGrader`로 바꿔 끼움

### 2. 연구 근거로 정하고, 써 보고 바꾼 복습 일정

처음에는 레슨(개념) 단위로 3 · 7 · 21일에 확인했습니다(successive relearning, Rawson & Dunlosky).
직접 써 보니 **질문 하나만 놓쳐도 레슨 전체가 돌아오고**, 보기 고르기만으로는 **스스로 설명할 수
있는지 알 수 없었습니다.** 그래서 단위를 핵심 질문으로 바꾸고, "망각은 첫 하루에 가장 가파르다",
"간격은 기억하려는 기간의 10~20%"(Cepeda 2008)를 근거로 간격을 1 · 3 · 7 · 18일로 다시 정했습니다.

그다음에는 **확인 방식**을 바꿨습니다. 처음에는 직접 답하는 확인이 "말로 설명하고 AI가 채점"이었는데,
매일 하기에는 질문 하나에 1~2분이 걸려 무거웠고 소리 내어 답하는 것이 부담이었습니다. 그래서 매일 복습의
확인은 **모델을 부르지 않는 빈칸 채우기**로 바꾸고, 말로 답하기는 하고 싶을 때 하는 면접 대비 연습으로 뗐습니다.
앞 단계의 확인 일부를 맡던 문제도 일정에서 떼어 복습 끝의 적용 문제로 옮겼습니다. 첫 복습의 72%가 문제라 핵심 질문을
거의 묻지 않았고, 빈칸 사이에 끼어 흐름이 끊겼기 때문입니다. 일정을 움직이는 판정은 늘 같은 결과가 나오는 빈칸만 맡고,
AI 채점과 스스로 매긴 표시, 적용 문제는 연습으로만 남깁니다.

일정 계산은 상태 없는 순수 함수로 두고, `MutableClock`으로 날짜를 움직이는 통합 테스트로 고정했습니다.

```java
// learning/CoreQuestionSchedule.java — 놓치면 다음 날, 한 단계만 내린다
static Next afterCheck(int stage, boolean passed, LocalDate today) {
    if (!passed) {
        return new Next(Math.max(FIRST, stage - 1), today.plusDays(1));
    }
    int next = stage + 1;
    return next == GRADUATED ? new Next(GRADUATED, null)
                             : new Next(next, today.plusDays(gapDays(next)));
}
```

- 며칠 쉬고 돌아와도 질리지 않게 **하루 복습 상한**(하루에 배우는 레슨 하나에 20문항). 더 하고 싶은 사람에게는 "더 많이"만 열고 간격을 당기는 "더 일찍"은 열지 않음
- 메인 화면에는 **줄어들지 않는 값**(연속 학습, 배운 개념, 장기 기억 개념)만 두고, 내려갈 수 있는 정답률은 기록 화면에만 둠
- 매번 고르기 번거로운 확신도 입력, 문제가 많아 지치는 레슨은 사용해 보고 **걷어냄** (배운 날은 핵심 질문당 1문제)

### 3. 콜드 스타트 40초 → 0.23초

비용을 0원에 가깝게 하려고 Cloud Run을 **요청이 없으면 0대**로 두었더니, 첫 요청이 40초 걸렸습니다.
1 CPU · 512MB로 로컬에서 재현해 시작 16.9초를 나눠 보니 **9.3초가 문제 파일 가져오기**였습니다.

1. **가져오기 건너뛰기** — 문제 파일 전체와 빌드 시각의 SHA-256이 지난번과 같으면 통째로 건너뜀 → 7.7초
2. **CDS(Class Data Sharing)** 아카이브를 이미지에 포함, `SerialGC` · `TieredStopAtLevel=1` → 약 4초
3. **포트를 열기 전에 가져오기 완료** — Cloud Run은 포트가 열리면 시작이 끝난 것으로 보고 CPU를 줄이기 때문에,
   `ApplicationRunner`에서 `SmartInitializingSingleton`으로 옮겨 배포 직후 옛 문제가 보이던 문제도 함께 해결
4. **깨워 두기** — GitHub Actions 예약 실행이 한 번도 돌지 않아 Cloud Scheduler(10분 간격, 2026-12-03부터 24시간)로 교체,
   프론트도 페이지를 열 때 `/api/me`로 미리 깨움 → **첫 요청 0.23초**

### 4. 콘텐츠를 코드처럼 — 커밋 = 문제 버전, CI = 형식 검사

문제는 DB에 직접 넣지 않고 콘텐츠 저장소의 YAML 파일에서 가져옵니다.

- **검사기 하나를 두 곳에서** — Spring과 DB 없이 도는 `checkContent` 태스크를 콘텐츠 저장소 CI가 그대로
  실행하고, 서버도 시작할 때 같은 검사를 해서 **오류가 하나라도 있으면 아무것도 가져오지 않습니다.**
- **내용 해시로 버전 관리** — 문제 내용이 바뀌면 `QuestionVersion`을 새로 만들고 이전 버전과 풀이 기록은
  보존합니다. 검수 상태나 순서만 바뀌면 새 버전을 만들지 않고, 파일에서 빠진 문제는 지우지 않고 숨깁니다.
  같은 파일을 여러 번 가져와도 결과가 같습니다(멱등).
- **자동 반영** — 콘텐츠 저장소의 CI가 통과하면 `repository_dispatch`로 이 저장소에 신호를 보내고,
  문제 파일을 이미지에 넣어 다시 배포합니다.

### 5. 백엔드 설계 — 경계, 멱등성, 단순한 인프라

- **모듈러 모놀리스** — `auth` · `content` · `grading` · `learning` · `plan` · `reminder` · `admin` 패키지로 나누고, `learning`은
  `content`의 엔티티 대신 `QuestionCatalog` 서비스만 씁니다. 가져오기 뒤 다른 모듈이 자기 데이터를
  맞추는 훅(`AfterContentImport`)으로 의존 방향을 지켰습니다.
- **제출 멱등성** — 클라이언트가 만든 UUID(`clientSubmissionId`)를 유니크 제약으로 받고 먼저 `saveAndFlush`해,
  모바일에서 같은 요청이 두 번 와도 한 번만 처리합니다. 복습 일정 행은 잠가서 갱신합니다.
- **같은 도메인 프록시** — Next.js가 `/api/**`, `/oauth2/**`를 백엔드로 넘겨 브라우저에는 도메인 하나로 보이게 했고,
  세션 쿠키 + CSRF 토큰(`XSRF-TOKEN`) 구조를 단순하게 유지했습니다.
- **Redis 없이 세션** — 서버리스 배포에 저장소를 하나 더 두지 않으려고 세션을 Postgres(Spring Session JDBC)에 둡니다.
- **테스트** — 백엔드 210개(Testcontainers로 실제 PostgreSQL), 프론트 252개. 1 · 3 · 7 · 18일 시나리오를 시계를
  움직여 검증합니다.

### 6. 모바일 실기기에서 만난 문제들

- **안드로이드 Chrome 음성 인식** — `continuous` 모드에서 같은 말을 여러 번 돌려줘서 껐더니, 재시작 조건에도
  같은 검사가 걸려 한 문장 뒤 마이크가 꺼졌습니다. 문장이 끝날 때마다 새 인식기로 다시 듣고, 2분간 말이
  없을 때만 끄도록 했습니다.
  ```ts
  const quiet = failure === null || failure === "no-speech";
  const idle = Date.now() - heardAt.current;
  if (quiet && idle < IDLE_LIMIT_MS) {
    restart.current = setTimeout(begin, 250);   // 조용히 끝났으면 다시 듣는다
    return;
  }
  ```
- **갤럭시 폴드 터치 어긋남** — 접은 화면에서 펼치면 교차 출처 iframe의 화면 위치가 새로 계산되지 않아 터치가
  아래로 밀렸습니다. 화면 폭이 바뀌면 iframe을 1px 움직였다 되돌려 Chrome이 위치를 다시 계산하게 하고,
  주소창 애니메이션을 고려해 150ms · 700ms에 두 번 실행했습니다. 지금은 레슨 본문과 찾아보기를 앱이 직접 그려
  iframe이 없어졌고, 이 우회도 함께 지웠습니다.
- **디자인 규칙 문서화** — 라벤더 한 가지 테마 색, 민트 · 산호는 정답/오답 판정에만, 글자 대비 WCAG AA(4.5:1),
  `prefers-reduced-motion` 존중, 320px에서도 깨지지 않는 레이아웃(`docs/design.md`).

---

## 🗂️ 프로젝트 구조

```
backend/   (app.retrievo, Spring Boot)
  auth/          카카오 · Google · 네이버 OAuth2, SecurityConfig, SPA용 CSRF
  content/       레슨 · 문제 · 버전 엔티티, ContentImporter, QuestionCatalog(모듈 경계)
    file/        YAML 파서 · 검증기 · checkContent CLI
  grading/       AnswerGrader, ClaudeAnswerGrader, GradingPrompt
  learning/      제출(멱등), 복습 일정, 빈칸 판정, 설명 채점, 카드 표시, 학습량, 홈 · 기록 · 연속 학습
  plan/          요금제 권한(무료 범위 · 채점 한도), Google Play 결제 확인
  reminder/      복습 알림(웹 푸시 구독 · 암호화 · 발송 · 문구)
  admin/         읽기 전용 운영 지표
  resources/db/migration/   Flyway V1~V22
  src/test/      통합 테스트 + 채점 측정 답 세트(grading-eval)
frontend/src/  (Next.js)
  app/           오늘 · 레슨 · 복습(/check) · 카드(/cards) · 면접 대비(/interview) · 기록 · 나 · 약관 · 로그인 · 관리자 · manifest · icon
  features/      today, lessons, lesson-body(레슨 본문 · 그림), solve, check(복습 · 빈칸 · 설명 · 졸업),
                 cards, interview, report, reminder, me, login, legal, admin
  lib/           api(http · mock), blanks(빈칸 판정 · 힌트), cards, useSpeechInput, analytics, highlight
docs/          문제 파일 형식 · 배포 · 디자인 규칙 · 운영 기록 · 출시 계획과 결정 기록 · Play 결제 설정
.github/workflows/   backend(테스트 → Cloud Run) · frontend(lint · typecheck · test · build)
```

---

## 📅 개발 타임라인 (커밋 기반)

- **11.17** — Spring Boot 뼈대 · Flyway · Testcontainers · CI, YAML 문제 형식과 가져오기, 핵심 루프 API
- **11.18–19** — 프론트 뼈대, 지연 확인 화면, 졸업 기준, 레슨 목록 · 풀이 · 기록 화면, 이름을 "콕"에서 **Retrievo**로 변경
- **11.20** — 카카오 로그인, **운영 배포**(Cloud Run · Supabase · Vercel), 콘텐츠 저장소 자동 배포 연결
- **11.22–24** — 앱 안 레슨 본문, 줄지 않는 성장 값, 확신도 입력 제거, 배운 날 핵심 질문당 1문제
- **11.27** — 보기 섞기, **콜드 스타트 개선**(가져오기 건너뛰기 · CDS · Cloud Scheduler)
- **11.28–29** — 디자인 규칙 문서와 오늘 화면 재설계, **AI 채점**과 측정 도구 `gradeEval`
- **11.30** — **핵심 질문 단위 복습(1 · 3 · 7 · 18일)** 전환, 음성 답변, 전체 측정 세트와 괄호 분리, 안드로이드 · 폴드 대응
- **12.01** — 놓친 질문 맞힐 때까지 다시 묻기, PWA, 해설 마크다운, 짧은 정답 측정 세트
- **12.02** — **"맞게 말했어요" 바로잡기**, 포인트 "사실 하나" 기준과 재측정, 계정 삭제 · 약관 · 요금제 권한 · Play 결제 연동,
  운영 주소 `retrievo.kr`, **레슨 본문을 앱이 직접 그림**(iframe 제거), 운영 지표 `/admin`
- **12.03** — 방문 통계(PostHog), **복습 푸시 알림**, 넓은 화면(PC) 대응, 로그인하면 방금 푼 답 이어받기, **카드 복습**
- **12.04–06** — 빈칸 채우기 시범(JPA) → 빈칸 문장을 채점 포인트와 떼어 문제 파일의 `blanks`로, 전 과정에 적용
- **12.07** — **매일 복습의 확인을 빈칸 채우기로 바꾸고, 말로 답하기를 면접 대비로 분리**
- **12.09–10** — 레슨 본문에 그림 블록, 메뉴 화면을 로그인 없이 열기, Google · 네이버 로그인
- **12.11** — 카드 복습을 모두 뒤집는 카드로, 빈칸 힌트를 화면 아래 버튼 하나로
- **12.12** — 기록 화면 재구성(달력 · 학습 시간 · 기억 곡선), 리트리버 로고
- **12.13** — 카드 더미 넘기기와 "다시 볼 카드" 저장, **하루 학습량 고르기**
- **12.14** — 빈칸의 첫 힌트는 통과로(졸업 확인 제외), 문서 정리
- **12.18** — **매일 복습은 빈칸 채우기만, 문제는 복습 끝의 적용 문제로 분리**

---

## 🚀 로컬 실행

```bash
# 프론트 (백엔드 없이 목 API로 실행)
cd frontend && pnpm install && pnpm dev      # http://localhost:3000

# 백엔드 테스트 (Docker 필요 — Testcontainers)
cd backend && ./gradlew test

# 채점 품질 측정 (ANTHROPIC_API_KEY 필요, 비용 발생)
cd backend && ./gradlew gradeEval
```

<details>
<summary><b>백엔드 로컬 실행 · 카카오 로그인 설정</b></summary>

로컬에서 서버 띄우기 (JDK 21, Docker 필요):

1. 저장소 루트에서 `docker compose up -d`로 PostgreSQL을 띄운다 (DB · 계정 · 비밀번호 `retrievo`)
2. IntelliJ에서 `backend`를 Gradle 프로젝트로 연다. Gradle JVM은 21
3. `RetrievoApplication`을 실행한다. 활성 프로필 `local`, 프로그램 인수 `--retrievo.content.import-dir=<dev-lessons>/content/questions`
4. 임시 로그인용 사용자를 넣는다: `docker compose exec postgres psql -U retrievo -d retrievo -c "insert into users (nickname) values ('me') returning id;"`
5. `curl -H "X-Dev-User-Id: 1" http://localhost:8080/api/lessons`로 확인한다 (`X-Dev-User-Id`는 local · test 프로필에서만 동작)
6. 프론트를 이 서버에 붙이려면 `frontend/.env.example`을 `frontend/.env.local`로 복사해 `NEXT_PUBLIC_API_MODE=http`, `NEXT_PUBLIC_DEV_USER_ID=1`로 두고 `pnpm dev`를 다시 실행한다. 프론트가 모든 `/api` 요청에 `X-Dev-User-Id`를 붙인다

`docker compose start` / `stop`으로 DB를 켜고 끄고, `docker compose down -v`는 DB를 완전히 지운다 (임시 로그인 사용자도 사라지므로 4번을 다시 한다). PostgreSQL을 Windows에 설치하지 않고 Docker로 쓰는 것은 CI와 테스트(Testcontainers)가 쓰는 PostgreSQL 16과 버전을 맞추려는 것이다.

Windows에서 막혔던 곳:

- **백엔드가 `SQL State 28P01`(비밀번호 인증 실패)로 시작하지 못하고 콘솔 한글이 깨진다** — PC에 Windows용 PostgreSQL이 서비스로 설치되어 있으면 Docker와 둘 다 5432에서 기다리고, 백엔드는 `retrievo` 사용자가 없는 Windows 쪽에 붙는다. `netstat -ano | findstr :5432`에 PID가 둘 나오면 이 경우다. 관리자 PowerShell에서 `Stop-Service postgresql-x64-15`, `Set-Service postgresql-x64-15 -StartupType Manual`로 멈춘다 (서비스 이름은 설치한 버전에 따라 다르다). 둘을 함께 써야 하면 `compose.yaml`의 포트를 5433으로 바꾸고 `application-local.yml`도 맞춘다
- **Docker Desktop의 Images 탭 ▶로 띄운 컨테이너가 바로 꺼진다** (`superuser password is not specified`) — ▶는 `compose.yaml`의 설정 없이 새 컨테이너를 만든다. 그 컨테이너를 지우고 저장소 루트에서 `docker compose up -d`로 만든다. 그 뒤 Containers 탭에서 켜고 끄는 것은 괜찮다
- **`pnpm dev`가 `listen EACCES: permission denied 0.0.0.0:3000`** — 3000을 쓰는 프로그램이 없는데도 난다. Windows의 동적 포트 범위가 1024부터로 바뀌어 있으면 Hyper-V/WSL(winnat)이 낮은 포트 묶음을 예약하고, 3000이 그 안에 들어간다. `netsh interface ipv4 show excludedportrange protocol=tcp`와 `netsh int ipv4 show dynamicport tcp`로 확인한다. 관리자 PowerShell에서 `netsh int ipv4 set dynamicport tcp start=49152 num=16384`, `netsh int ipv6 set dynamicport tcp start=49152 num=16384`로 기본값으로 되돌리고 `net stop winnat`, `net start winnat`(또는 재부팅). 급하면 `next dev -p 4000`
- **IntelliJ 터미널의 PSReadLine 경고** — 표시 문제일 뿐이다. PowerShell 7을 설치하고(`winget install Microsoft.PowerShell`) IntelliJ 설정의 터미널 셸 경로를 `pwsh.exe`로 바꾸면 사라진다

카카오 로그인:

1. [카카오 개발자](https://developers.kakao.com)에서 애플리케이션을 만들고 **카카오 로그인**을 켠다
2. Redirect URI에 `<프론트 주소>/login/oauth2/code/kakao`를 등록한다. 로컬은 `http://localhost:3000/login/oauth2/code/kakao`
3. **동의항목**에서 "닉네임(profile_nickname)"을 켠다. 받지 못하면 이름은 "학습자"로 만든다
4. **보안**에서 Client Secret을 만들고 사용 상태로 둔다
5. 백엔드 환경 변수: `KAKAO_CLIENT_ID`(REST API 키), `KAKAO_CLIENT_SECRET`, `RETRIEVO_PUBLIC_URL`(기본 `http://localhost:3000`)
6. 프론트는 `NEXT_PUBLIC_API_MODE=http`로 띄우고 `NEXT_PUBLIC_DEV_USER_ID`는 비워 둔다

Google, 네이버 로그인도 같은 방식이다. Redirect URI는 끝만 `google`, `naver`로 바뀌고, 백엔드 환경 변수는 `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET`, `NAVER_CLIENT_ID` · `NAVER_CLIENT_SECRET`이다. 프론트의 `NEXT_PUBLIC_LOGIN_PROVIDERS=kakao,google,naver`에 적은 것만 로그인 화면에 버튼이 보인다. 등록 방법은 [docs/deploy.md](docs/deploy.md)의 "Google, 네이버 로그인".

주요 API:

| 요청 | 내용 |
| --- | --- |
| `GET /api/lessons` | 레슨 목록 (단원 · 레슨 순서) |
| `GET /api/lessons/{id}/questions` | 레슨의 판정 문제. 정답과 해설은 담지 않는다 |
| `POST /api/submissions` | 답 제출. `clientSubmissionId`로 멱등 처리, 응답에서 처음으로 정답과 해설을 준다 |
| `GET /api/me/reviews/today` | 오늘 복습할 핵심 질문. 확인 방식은 서버가 정하고 보통 빈칸 채우기다. `extra`로 한도를 넘긴 복습을 더 받는다 |
| `GET /api/me/reviews/applications` | 오늘 통과한 질문의 안 푼 문제(적용 문제). 하루 3개까지이고 답은 `PRACTICE`로 낸다 |
| `POST /api/me/reviews/explanations` | 직접 답한 것(빈칸, 글이나 말, 스스로 체크)을 판정한다. 면접 대비 연습은 일정에 반영하지 않는다 |
| `GET /api/me/cards` | 카드 복습에 낼 질문(배운 질문). `PUT`/`DELETE /api/me/cards/{id}/mark`로 다시 볼 카드를 표시한다 |
| `PUT /api/me/pace` | 하루에 배울 새 레슨 수(1~5). 하루 복습 한도가 따라 정해진다 |
| `GET`/`PUT /api/me/reminder` | 복습 알림을 받을지와 받는 시각 |
| `GET /api/me/home` | 오늘 화면: 오늘 할 일, 연속 학습, 배운 개념 수 등 쌓이기만 하는 값, 최근 기억률, 자주 놓치는 질문 |
| `GET /api/me/report` | 기록 화면: 최근 53주 학습한 날과 학습한 시간, 간격별 통과율(기억 곡선), 과정별 기억률 |
| `POST /api/me/study-time` | 화면이 잰 학습 시간(초)을 오늘의 합계에 더한다. 한 번에 300초까지 |
| `GET /api/me` | 내 프로필 |
| `GET /api/me/plan` | 내 요금제(무료 · 구독 · 이용권)와 무료 범위, 하루 채점 한도 |
| `GET /api/play/config` | Play 결제를 받는지, 앱 패키지, 상품 id |
| `POST /api/me/purchases/play` | Play 결제(또는 복원할 구매)를 확인하고 이용권으로 만든다 |
| `POST /api/play/notifications` | Google Play 실시간 개발자 알림(Pub/Sub 푸시, OIDC 토큰으로 확인) |
| `DELETE /api/me` | 계정 삭제 (204). 학습 기록과 모든 로그인 세션까지 지운다 |
| `POST /api/try/answers` | 로그인 없이 둘러보기. 레슨의 배운 날 문제를 채점만 하고 저장하지 않는다 |
| `POST /api/logout` | 로그아웃 (204) |
| `GET /oauth2/authorization/{kakao,google,naver}` | 카카오, Google, 네이버 로그인 시작 |

배포 설정과 운영 메모는 [docs/deploy.md](docs/deploy.md), Play 결제 설정은 [docs/play-billing.md](docs/play-billing.md), 문제 파일 형식은 [docs/content-format.md](docs/content-format.md), 정한 것과 그 이유는 [docs/roadmap.md](docs/roadmap.md).

</details>

---

<p align="center"><em>Retrievo — 답을 먼저 꺼내고, 잊을 때쯤 다시.</em></p>

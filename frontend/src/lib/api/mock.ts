import { isCorrect } from "../grading";
import { weekDates } from "../memory";
import { blankPoints, freeHints, gradePoint } from "../blanks";
import { serviceDate } from "../schedule";
import { mockAdminMetrics, mockFeedback } from "./mockAdmin";
import { mockCards } from "./mockCards";
import {
  ApiError,
  DEFAULT_PACE,
  type AdminLesson,
  type ConceptStatus,
  type DayActivity,
  type ExplanationRequest,
  type ExplanationResult,
  type Home,
  type LessonSummary,
  type MyPlan,
  type QuestionView,
  type Report,
  type RetrievoApi,
  type ReviewItem,
  type ReviewNext,
  type SubmissionResult,
} from "./types";

/*
 * 백엔드 없이 화면을 개발하는 목 API. 응답 형식은 실제 API와 같다.
 * 문제 내용은 예시다. 실제 문제 원본은 dev-lessons의 YAML 파일이다.
 */

interface MockQuestion extends QuestionView {
  lessonId: number;
  answer: string;
  explanation: string;
  sourceUrl: string | null;
}

const HIBERNATE_FETCHING = "https://docs.jboss.org/hibernate/orm/6.6/userguide/html_single/Hibernate_User_Guide.html#fetching";

const questions: MockQuestion[] = [
  {
    questionVersionId: 101,
    lessonId: 1,
    conceptId: 11,
    type: "MULTIPLE_CHOICE",
    body: "아래 코드를 실행하면 SELECT는 모두 몇 번 실행될까요?",
    code: [
      "// 팀 10개, 각 팀의 members는 LAZY",
      "List<Team> teams = teamRepository.findAll();",
      "for (Team t : teams) {",
      "    t.getMembers().size();",
      "}",
    ].join("\n"),
    choices: ["1번", "2번", "10번", "11번"],
    answer: "4",
    explanation:
      "**SELECT는 11번 나가요.** 팀 목록을 가져오는 SELECT 1번에, 팀마다 `members`를 읽는 SELECT가 10번 더 나가요.\n\n- 목록 1번에 항목마다 N번, 그래서 N+1이에요\n- `t.getMembers().size()`가 LAZY 컬렉션을 초기화하는 순간이에요",
    sourceUrl: HIBERNATE_FETCHING,
  },
  {
    questionVersionId: 104,
    lessonId: 1,
    conceptId: 11,
    type: "OX",
    body: "연관관계를 EAGER로 바꾸면 findAll()에서 생기는 N+1이 사라진다.",
    code: null,
    choices: null,
    answer: "X",
    explanation:
      "JPQL로 목록을 가져온 뒤 EAGER 연관관계를 채우려고 항목마다 SELECT가 다시 나가요. 쿼리 시점만 앞당겨질 뿐 N+1은 그대로예요.",
    sourceUrl: HIBERNATE_FETCHING,
  },
  {
    questionVersionId: 105,
    lessonId: 1,
    conceptId: 11,
    type: "CODE_PREDICT",
    body: "fetch join으로 바꾼 아래 코드에서 SELECT는 몇 번 나갈까요?",
    code: [
      '@Query("select t from Team t join fetch t.members")',
      "List<Team> findAllWithMembers();",
      "",
      "teamRepository.findAllWithMembers()",
      "    .forEach(t -> t.getMembers().size());",
    ].join("\n"),
    choices: ["1번", "2번", "11번"],
    answer: "1",
    explanation: "fetch join은 팀과 members를 한 번의 SELECT로 함께 가져와요. 루프에서 members를 읽어도 추가 쿼리가 없어요.",
    sourceUrl: HIBERNATE_FETCHING,
  },
  {
    questionVersionId: 102,
    lessonId: 2,
    conceptId: 12,
    type: "LINE_PICK",
    body: "트랜잭션 없이 실행되는 호출이 있는 줄을 고르세요.",
    code: [
      "@Service",
      "class CouponService {",
      "  void issueAll(List<User> users) {",
      "    users.forEach(this::issue);",
      "  }",
      "  @Transactional",
      "  void issue(User u) { /* 발급 */ }",
      "}",
    ].join("\n"),
    choices: null,
    answer: "4",
    explanation:
      "**4번째 줄의 `issue()`에는 트랜잭션이 걸리지 않아요.** `this::issue`는 같은 클래스 안의 호출이라 프록시를 거치지 않아요.\n\n- 그래서 `issue()`의 `@Transactional`이 적용되지 않아요\n- 걸리게 하려면 다른 빈으로 옮겨 프록시를 거치게 해요",
    sourceUrl: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html",
  },
  {
    questionVersionId: 103,
    lessonId: 3,
    conceptId: 13,
    type: "OX",
    body: "SQL 표준의 REPEATABLE READ 격리 수준은 팬텀 리드를 막는다.",
    code: null,
    choices: null,
    answer: "X",
    explanation:
      "SQL 표준에서 REPEATABLE READ는 팬텀 리드를 허용하고, SERIALIZABLE만 막아요. MySQL InnoDB와 PostgreSQL은 구현 방식 덕분에 REPEATABLE READ에서도 대부분 막아 주지만, 표준이 보장하는 것은 아니에요.",
    sourceUrl: "https://www.postgresql.org/docs/current/transaction-iso.html",
  },
  {
    questionVersionId: 106,
    lessonId: 5,
    conceptId: 15,
    type: "MULTIPLE_CHOICE",
    body: "같은 결제 요청이 두 번 들어와도 한 번만 처리되게 하려면 무엇을 기준으로 막아야 할까요?",
    code: null,
    choices: ["요청이 들어온 시각", "클라이언트가 만든 멱등 키", "사용자 id", "결제 금액"],
    answer: "2",
    explanation:
      "클라이언트가 요청마다 만든 멱등 키를 유니크 제약으로 저장하면, 같은 키로 다시 온 요청은 처음 결과를 돌려주고 다시 처리하지 않아요.",
    sourceUrl: null,
  },
];

const lessonRows: Omit<LessonSummary, "orderInUnit">[] = [
  { id: 1, key: "jpa-n-plus-1", unit: "JPA", title: "N+1 문제", questionCount: 3 },
  { id: 2, key: "transactional-proxy", unit: "Spring", title: "@Transactional 자기 호출", questionCount: 1 },
  { id: 3, key: "isolation-level", unit: "DB", title: "격리 수준과 팬텀 리드", questionCount: 1 },
  { id: 4, key: "jpa-persistence-context", unit: "JPA", title: "영속성 컨텍스트", questionCount: 0 },
  { id: 5, key: "idempotency", unit: "설계", title: "멱등성", questionCount: 1 },
  { id: 6, key: "db-index", unit: "DB", title: "인덱스와 실행 계획", questionCount: 0 },
  { id: 7, key: "spring-di", unit: "Spring", title: "의존성 주입과 빈 생명주기", questionCount: 0 },
  { id: 8, key: "http-cache", unit: "네트워크", title: "HTTP 캐시", questionCount: 0 },
  { id: 9, key: "java-gc", unit: "Java", title: "GC와 메모리 영역", questionCount: 0 },
  { id: 10, key: "optimistic-lock", unit: "JPA", title: "낙관적 락", questionCount: 0 },
  { id: 11, key: "deadlock", unit: "DB", title: "교착 상태", questionCount: 0 },
  { id: 12, key: "tcp-handshake", unit: "네트워크", title: "TCP 연결", questionCount: 0 },
  { id: 13, key: "java-concurrency", unit: "Java", title: "동시성과 synchronized", questionCount: 0 },
  { id: 14, key: "redis-cache", unit: "설계", title: "캐시 전략", questionCount: 0 },
];

/** 과정 안 순서는 목록에 나온 순서로 매긴다 (서버의 lesson_rank와 같은 규칙) */
const lessons: LessonSummary[] = lessonRows.map((l, i) => ({
  ...l,
  orderInUnit: lessonRows.slice(0, i + 1).filter((o) => o.unit === l.unit).length,
}));

const conceptNames: Record<number, string> = {
  11: "JPA · N+1 문제",
  12: "Spring · @Transactional 자기 호출",
  13: "DB · 격리 수준과 팬텀 리드",
  14: "JPA · 영속성 컨텍스트",
  15: "설계 · 멱등성",
  16: "DB · 인덱스와 실행 계획",
  17: "Spring · 의존성 주입과 빈 생명주기",
  18: "네트워크 · HTTP 캐시",
  19: "Java · GC와 메모리 영역",
  20: "JPA · 낙관적 락",
  21: "DB · 교착 상태",
  22: "네트워크 · TCP 연결",
};

const conceptLesson: Record<number, number> = {
  11: 1,
  12: 2,
  13: 3,
  14: 4,
  15: 5,
  16: 6,
  17: 7,
  18: 8,
  19: 9,
  20: 10,
  21: 11,
  22: 12,
};

/**
 * 개념마다 통과한 확인 수(0 = 배우는 중, 4 = 졸업), 지금까지 가장 높았던 단계, 배운 지 며칠, 다음 확인까지 며칠.
 * 15(멱등성)는 아직 풀지 않은 개념이라 없다
 */
const progress: Record<
  number,
  { stage: number; best: number; learnedDaysAgo: number; dueInDays: number }
> = {
  12: { stage: 1, best: 2, learnedDaysAgo: 8, dueInDays: 0 },
  11: { stage: 1, best: 1, learnedDaysAgo: 3, dueInDays: 0 },
  13: { stage: 3, best: 3, learnedDaysAgo: 21, dueInDays: 0 },
  14: { stage: 4, best: 4, learnedDaysAgo: 30, dueInDays: 0 },
  16: { stage: 4, best: 4, learnedDaysAgo: 40, dueInDays: 0 },
  17: { stage: 4, best: 4, learnedDaysAgo: 36, dueInDays: 0 },
  18: { stage: 3, best: 3, learnedDaysAgo: 12, dueInDays: 9 },
  19: { stage: 3, best: 3, learnedDaysAgo: 10, dueInDays: 11 },
  20: { stage: 2, best: 2, learnedDaysAgo: 5, dueInDays: 2 },
  21: { stage: 2, best: 3, learnedDaysAgo: 15, dueInDays: 1 },
  22: { stage: 1, best: 1, learnedDaysAgo: 1, dueInDays: 2 },
};

/**
 * 오늘 복습할 핵심 질문 (예시). 실제로는 백엔드가 질문마다의 일정에서 고른다 (ADR-027).
 * keywords: 포인트마다 답에 이 말 가운데 하나가 있으면 들어 있다고 본다. 실제 채점은 모델이 뜻으로 판정한다.
 * item.blanks가 있는 질문은 빈칸 채우기로 확인한다. 세 번째 질문은 빈칸 문장이 없어 말이나 글로 답하는 예다.
 * conceptId: 이 질문을 통과하면 기억 기록이 느는 개념 (예시로 마지막 복습인 질문 하나에만 둔다)
 */
interface MockReview {
  item: ReviewItem;
  points: string[];
  keywords: string[][];
  modelAnswer: string;
  conceptId?: number;
  /** 이 질문의 적용 문제. 통과하면 복습 끝에 낸다 */
  problemId?: number;
  done: boolean;
  /** 오늘 통과했는가. 적용 문제를 고를 때 본다 */
  passed?: boolean;
}

const reviews: MockReview[] = [
  {
    item: {
      coreQuestionId: 501,
      lessonKey: "jpa-n-plus-1",
      lessonTitle: "N+1 문제",
      anchor: "q1",
      text: "N+1 문제는 무엇이고 왜 생기나요?",
      kind: "BLANKS",
      last: false,
      relearn: false,
      dueDate: serviceDate(0),
      problem: null,
      blanks: [
        "목록 조회 1번 뒤에, 행마다 연관을 읽는 쿼리가 {N번|N|n번} 더 나가요",
        "{지연 로딩|LAZY|레이지 로딩|lazy loading}은 연관을 처음 쓸 때 행마다 따로 조회해요 (그래서 행 수만큼 쿼리가 늘어요)",
      ],
    },
    points: [
      "목록 조회 1번에 더해, 행마다 연관 데이터를 읽는 쿼리가 N번 더 나가요",
      "지연 로딩은 연관 데이터를 처음 쓸 때 행마다 따로 조회해서 생겨요",
    ],
    keywords: [
      ["N번", "추가", "더 나가", "한 번씩"],
      ["지연", "LAZY", "레이지", "처음 쓸 때"],
    ],
    modelAnswer:
      "목록을 1번 조회한 뒤 각 행의 연관 데이터를 읽느라 쿼리가 N번 더 나가는 문제예요. 지연 로딩은 연관 데이터를 처음 쓸 때 행마다 따로 조회하기 때문에 생겨요.",
    problemId: 105,
    done: false,
  },
  {
    item: {
      coreQuestionId: 502,
      lessonKey: "transactional-proxy",
      lessonTitle: "@Transactional 자기 호출",
      anchor: "q2",
      text: "같은 클래스 안에서 부르면 왜 트랜잭션이 걸리지 않나요?",
      kind: "BLANKS",
      last: false,
      relearn: false,
      dueDate: serviceDate(0),
      problem: null,
      blanks: ["같은 클래스 안의 호출은 {프록시|proxy|프락시}를 거치지 않아요 (그래서 트랜잭션을 여는 코드가 실행되지 않아요)"],
    },
    points: ["같은 클래스 안의 호출은 프록시를 거치지 않아서 트랜잭션을 여는 코드가 실행되지 않아요"],
    keywords: [["프록시", "proxy"]],
    modelAnswer:
      "트랜잭션은 프록시가 메서드 호출을 가로채서 열어요. 같은 클래스 안에서 부르면 프록시를 거치지 않아 걸리지 않아요.",
    problemId: 102,
    done: false,
  },
  {
    item: {
      coreQuestionId: 503,
      lessonKey: "isolation-level",
      lessonTitle: "격리 수준과 팬텀 리드",
      anchor: "q1",
      text: "REPEATABLE READ는 무엇을 막고 무엇을 막지 못하나요?",
      kind: "EXPLAIN",
      last: true,
      relearn: false,
      dueDate: serviceDate(0),
      problem: null,
    },
    points: [
      "같은 행을 다시 읽었을 때 값이 달라지는 것(반복 불가능 읽기)을 막아요",
      "SQL 표준으로는 팬텀 리드를 막지 못해요",
    ],
    keywords: [
      ["반복", "다시 읽", "같은 행", "값이 달라"],
      ["팬텀", "새로 생긴 행", "유령"],
    ],
    modelAnswer:
      "같은 행을 다시 읽어도 값이 달라지지 않게 막아요. 다만 SQL 표준으로는 조건에 맞는 새 행이 끼어드는 팬텀 리드까지는 막지 못해요.",
    conceptId: 13,
    done: false,
  },
  {
    item: {
      coreQuestionId: 504,
      lessonKey: "optimistic-lock",
      lessonTitle: "낙관적 락",
      anchor: "q1",
      text: "낙관적 락은 충돌을 어떻게 알아채나요?",
      kind: "BLANKS",
      last: false,
      relearn: true,
      dueDate: serviceDate(-1),
      problem: null,
      blanks: [
        "행에 {버전|version} 값을 두고, 수정할 때 읽은 값과 같은지 확인해요",
        "수정된 행이 {0건|0|0개}이면 그사이 다른 트랜잭션이 바꾼 것이에요 (예외를 던져요)",
      ],
    },
    points: [
      "행에 버전 값을 두고, 수정할 때 읽었던 버전과 같은지 조건으로 확인해요",
      "수정된 행이 0건이면 그사이 다른 트랜잭션이 바꾼 것으로 보고 예외를 던져요",
    ],
    keywords: [
      ["버전", "version"],
      ["0건", "0개", "예외", "실패"],
    ],
    modelAnswer:
      "행에 버전 값을 두고, 수정할 때 처음 읽은 버전과 같은지를 조건으로 넣어요. 수정된 행이 0건이면 그사이 다른 트랜잭션이 바꾼 것이라 예외를 던져요.",
    done: false,
  },
];

/** 복습 결과를 반영한다 (백엔드 CoreQuestionSchedule과 같은 방향: 통과하면 더 뒤에, 놓치면 내일 다시) */
function recordReview(target: MockReview, passed: boolean): ReviewNext {
  target.done = true;
  target.passed = passed;
  checksDoneToday += 1;
  if (passed) checksCorrectToday += 1;
  return reviewNext(target, passed);
}

/** 복습 뒤의 일정. 마지막 복습을 통과하면 그 개념을 장기 기억으로 올린다 */
function reviewNext(target: MockReview, passed: boolean): ReviewNext {
  const graduated = passed && target.item.last;
  if (graduated && target.conceptId !== undefined && progress[target.conceptId]) {
    progress[target.conceptId] = { ...progress[target.conceptId], stage: 4, best: 4 };
  }
  return {
    stage: graduated ? 5 : passed ? 2 : 1,
    dueDate: graduated ? null : daysFromToday(passed ? 2 : 1),
    graduated,
    relearn: !passed && target.item.relearn,
  };
}

/** 같은 clientSubmissionId로 다시 보낸 설명 답은 처음 결과를 돌려준다 */
const explained = new Map<string, ExplanationResult>();
let nextExplanationId = 1;

/** 빈칸 채우기로 낸 답. 줄마다 모든 빈칸을 맞혔는지, 힌트를 봐도 되는 만큼만 봤는지 다시 판정한다 (백엔드 ExplanationService.blanked와 같은 방향) */
function blanked(target: MockReview, request: ExplanationRequest): Promise<ExplanationResult> {
  const lines = target.item.blanks ?? [];
  const parsed = blankPoints({ blanks: lines });
  if (!parsed || request.blankInputs?.length !== lines.length) throw new ApiError(400, "빈칸 답의 줄 수가 맞지 않는다");
  const points = parsed.map((point, i) => {
    // 놓쳐서 다시 묻는 답(target.done)은 서버에서 단계가 이미 내려가 있어 첫 힌트를 봐도 된다
    const hinted = (request.blankHints?.[i] ?? 0) > freeHints(target.item.last && !target.done);
    const right = gradePoint(point, request.blankInputs?.[i] ?? [], 0).right.every(Boolean);
    return { point: lines[i], included: right && !hinted, comment: "" };
  });
  const passed = points.every((p) => p.included);
  answersToday += 1;
  retrievals += 1;
  const before = target.conceptId === undefined ? 0 : (progress[target.conceptId]?.best ?? 0);
  const review = target.done ? null : recordReview(target, passed);
  const after = target.conceptId === undefined ? 0 : (progress[target.conceptId]?.best ?? 0);
  const result: ExplanationResult = {
    id: nextExplanationId++,
    passed,
    method: "BLANK",
    points,
    modelAnswer: target.modelAnswer,
    lessonKey: target.item.lessonKey,
    lessonTitle: target.item.lessonTitle,
    anchor: target.item.anchor,
    review,
    record: after > before ? { before, after } : null,
  };
  explained.set(request.clientSubmissionId, result);
  return delay(result);
}

/**
 * 면접 대비 연습으로 낸 답. 카드 목록의 질문에 답하고, 일정에는 반영하지 않는다.
 * 예시 채점: 포인트의 낱말(두 글자 이상) 가운데 하나가 답에 있으면 들어 있다고 본다
 */
function practiced(request: ExplanationRequest): Promise<ExplanationResult> {
  const card = mockCards.find((c) => c.coreQuestionId === request.coreQuestionId);
  if (!card) throw new ApiError(409, "아직 설명으로 확인할 수 없는 질문이다");
  const answer = request.answer ?? "";
  const points = card.points.map((point, i) => {
    const words = point.replace(/[`().,]/g, " ").split(/\s+/).filter((w) => w.length >= 2);
    const included = request.selfChecks ? request.selfChecks[i] === true : words.some((w) => answer.includes(w));
    const comment = request.selfChecks ? "" : included ? "답에 이 내용이 들어 있어요." : "이 내용은 답에서 찾지 못했어요.";
    return { point, included, comment };
  });
  const result: ExplanationResult = {
    id: nextExplanationId++,
    passed: points.every((p) => p.included),
    method: request.selfChecks ? "SELF" : "AI",
    points,
    modelAnswer: card.modelAnswer,
    lessonKey: card.lessonKey,
    lessonTitle: card.lessonTitle,
    anchor: card.anchor,
    review: null,
    record: null,
  };
  explained.set(request.clientSubmissionId, result);
  return new Promise((resolve) => setTimeout(() => resolve(result), request.selfChecks ? 150 : 1200));
}

/** 오늘 레슨에서 맞힌 문제. 개념의 레슨 문제를 모두 맞히면 배운 날 기준을 통과한다 (백엔드와 같은 규칙, ADR-021) */
const lessonCorrectToday: Record<number, Set<number>> = {};

/** 오늘 낸 답 수, 오늘 끝낸 확인 수, 지금까지 낸 답 수 (예시 값에서 시작한다) */
let answersToday = 0;
let checksDoneToday = 0;
let checksCorrectToday = 0;
let retrievals = 1284;

/** 오늘 아직 하지 않은 복습 수 */
const reviewsLeft = () => reviews.filter((r) => !r.done).length;

/** 고른 하루 학습량(새 레슨 수). 처음에는 1개다 (서버의 StudyPace.DEFAULT_LESSONS) */
let paceLessons = 1;
const pace = () => ({ ...DEFAULT_PACE, lessons: paceLessons, reviewLimit: paceLessons * DEFAULT_PACE.reviewsPerLesson });

/**
 * 주소에 ?later가 있으면 하루 한도를 2개로 줄여, 한도를 넘어 다음 날로 넘긴 질문이 있는 상태를 만든다.
 * 복습을 마친 화면의 "더 하기"를 눌러 볼 때 쓴다 (lib/testScreens.ts)
 */
const LATER_LIMIT = 2;
/** 이미 물은 때 (?ask) */
const mockAsked = new Set<string>();

const reviewLimit = () => (new URLSearchParams(window.location.search).has("later") ? LATER_LIMIT : pace().reviewLimit);
/** 오늘 몫으로 남은 복습 수와 다음 날로 넘긴 수 */
function reviewsToday(extra = 0) {
  const waiting = reviewsLeft();
  const due = Math.min(waiting, Math.max(0, reviewLimit() - checksDoneToday) + extra);
  return { due, later: waiting - due };
}

/** 어제까지 이어진 연속 학습 일수 (예시 값) */
const STREAK_UNTIL_YESTERDAY = 12;

/** 연습에 낸 문제 순서. 가장 오래전에 낸 문제를 먼저 낸다 (백엔드와 같은 규칙) */
const lastSeen = new Map<number, number>();
let seenClock = 0;

/** 같은 clientSubmissionId로 다시 보내면 처음 결과를 돌려준다 (백엔드와 같은 규칙) */
const submitted = new Map<string, SubmissionResult>();
let nextSubmissionId = 1;

function view(q: MockQuestion): QuestionView {
  const { conceptId, questionVersionId, type, body, code, choices } = q;
  return { conceptId, questionVersionId, type, body, code, choices };
}

const daysFromToday = (days: number) => serviceDate(days);

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), 150));
}

/** 처음 푼 개념은 배우는 중(0단계)으로 만들고, 레슨 문제를 오늘 모두 맞히면 1단계로 올려 다음 날 복습을 잡는다 */
function recordLessonAnswer(q: MockQuestion, correct: boolean) {
  const { conceptId } = q;
  progress[conceptId] ??= { stage: 0, best: 0, learnedDaysAgo: 0, dueInDays: 0 };
  if (!correct || progress[conceptId].stage > 0) return;
  const solved = (lessonCorrectToday[conceptId] ??= new Set());
  solved.add(q.questionVersionId);
  const all = questions.filter((it) => it.conceptId === conceptId && it.lessonId === q.lessonId);
  if (all.every((it) => solved.has(it.questionVersionId))) {
    progress[conceptId] = { stage: 1, best: 1, learnedDaysAgo: 0, dueInDays: 1 };
  }
}

/** 복습 알림 설정. 처음에는 꺼져 있고 저녁 8시가 기본이다 (서버의 Reminders.DEFAULT_HOUR) */
let reminderSetting = { enabled: false, hour: 20, minute: 0 };

/** 오늘 잰 학습 시간(초). 화면이 보낸 것을 이 탭에서 더해 둔다 */
let studySecondsToday = 0;

export const mockApi: RetrievoApi = {
  todayReviews: (extra = 0) => {
    const { due, later } = reviewsToday(extra);
    return delay({
      items: reviews
        .filter((r) => !r.done)
        .slice(0, due)
        .map((r) => r.item),
      later,
      doneToday: checksDoneToday,
    });
  },

  reviewApplications: () =>
    delay(
      reviews.flatMap((r) => {
        const q = r.passed ? questions.find((it) => it.questionVersionId === r.problemId) : undefined;
        if (!q || lastSeen.has(q.questionVersionId)) return [];
        const { coreQuestionId, lessonKey, lessonTitle, anchor, text } = r.item;
        return [{ coreQuestionId, lessonKey, lessonTitle, anchor, text, problem: view(q) }];
      }),
    ),

  answerKey: async (coreQuestionId) => {
    // 면접 대비 화면에서는 카드 목록의 질문이다 (예시 자료의 번호가 복습 질문과 겹친다)
    const card = window.location.pathname.startsWith("/interview") ? mockCards.find((c) => c.coreQuestionId === coreQuestionId) : undefined;
    const target = card ?? reviews.find((r) => r.item.coreQuestionId === coreQuestionId);
    if (!target || target.points.length === 0) throw new ApiError(409, "아직 설명으로 확인할 수 없는 질문이다");
    return delay({ points: target.points, modelAnswer: target.modelAnswer });
  },

  explain: async (request) => {
    const existing = explained.get(request.clientSubmissionId);
    if (existing) return delay(existing);
    if (request.practice) return practiced(request);
    const target = reviews.find((r) => r.item.coreQuestionId === request.coreQuestionId);
    if (!target || target.points.length === 0) throw new ApiError(409, "아직 설명으로 확인할 수 없는 질문이다");
    if (request.blankInputs) return blanked(target, request);
    // 화면에서 채점 실패를 확인할 때 쓴다: 답에 "채점 실패"를 넣으면 모델을 부를 수 없는 상황이 된다
    if (request.answer?.includes("채점 실패")) {
      await delay(null);
      throw new ApiError(503, "지금은 채점할 수 없다");
    }

    const answer = request.answer ?? "";
    const points = target.points.map((point, i) => {
      const included = request.selfChecks ? request.selfChecks[i] === true : target.keywords[i].some((k) => answer.includes(k));
      const comment = request.selfChecks ? "" : included ? "답에 이 내용이 들어 있어요." : "이 내용은 답에서 찾지 못했어요.";
      return { point, included, comment };
    });
    const passed = points.every((p) => p.included);
    answersToday += 1;
    retrievals += 1;
    const before = target.conceptId === undefined ? 0 : (progress[target.conceptId]?.best ?? 0);
    const review = target.done ? null : recordReview(target, passed);
    const after = target.conceptId === undefined ? 0 : (progress[target.conceptId]?.best ?? 0);

    const result: ExplanationResult = {
      id: nextExplanationId++,
      passed,
      method: request.selfChecks ? "SELF" : "AI",
      points,
      modelAnswer: target.modelAnswer,
      lessonKey: target.item.lessonKey,
      lessonTitle: target.item.lessonTitle,
      anchor: target.item.anchor,
      review,
      record: after > before ? { before, after } : null,
    };
    explained.set(request.clientSubmissionId, result);
    // 모델이 채점하는 데 걸리는 시간을 흉내 낸다
    return new Promise((resolve) => setTimeout(() => resolve(result), request.selfChecks ? 150 : 1200));
  },

  // 주소에 ?empty를 붙이면 아직 배운 질문이 없는 화면을 본다
  cards: () => delay(new URLSearchParams(window.location.search).has("empty") ? [] : mockCards.map((c) => ({ ...c }))),

  // 표시는 새로 고칠 때까지 남는다
  markCard: async (coreQuestionId, on) => {
    const card = mockCards.find((c) => c.coreQuestionId === coreQuestionId);
    if (card) card.marked = on;
    await delay(undefined);
  },

  lessons: () => delay(lessons),

  lesson: async (lessonId) => {
    const lesson = lessons.find((l) => l.id === lessonId);
    if (!lesson) throw new Error("없는 레슨이다");
    return delay(lesson);
  },

  lessonQuestions: async (lessonId) => {
    if (!lessons.some((l) => l.id === lessonId)) throw new Error("없는 레슨이다");
    return delay(questions.filter((q) => q.lessonId === lessonId).map(view));
  },

  concepts: () =>
    delay<ConceptStatus[]>(
      Object.entries(progress).map(([id, p]) => {
        const conceptId = Number(id);
        const lesson = lessons.find((l) => l.id === conceptLesson[conceptId]);
        const graduated = p.stage >= 4;
        return {
          conceptId,
          conceptName: conceptNames[conceptId],
          lessonId: lesson?.id ?? 0,
          lessonTitle: lesson?.title ?? "",
          stage: p.stage,
          graduated,
          learnedOn: p.stage > 0 ? daysFromToday(-p.learnedDaysAgo) : null,
          dueDate: graduated || p.stage === 0 ? null : daysFromToday(p.dueInDays),
          graduatedAt: graduated ? daysFromToday(-9) : null,
          bestStage: p.best,
        };
      }),
    ),

  practiceQuestion: async (conceptId) => {
    if ((progress[conceptId]?.stage ?? 0) < 1) throw new Error("연습할 수 있는 개념이 아니다");
    const candidates = questions.filter((it) => it.conceptId === conceptId);
    const q = [...candidates].sort(
      (a, b) => (lastSeen.get(a.questionVersionId) ?? -1) - (lastSeen.get(b.questionVersionId) ?? -1),
    )[0];
    if (!q) throw new Error("연습할 문제가 없다");
    return delay(view(q));
  },

  // 목에는 푸시 서비스가 없다. 설정만 이 탭에서 기억한다 (브라우저 쪽 상태는 lib/push.ts가 흉내 낸다)
  pushConfig: () => delay({ enabled: true, publicKey: "" }),
  reminder: () => delay({ ...reminderSetting }),
  saveReminder: (setting) => {
    reminderSetting = { ...setting };
    return delay({ ...reminderSetting });
  },
  testReminder: () => delay({ sent: 1 }),
  addPushSubscription: () => delay(undefined),
  removePushSubscription: () => delay(undefined),

  logout: () => delay(undefined),

  deleteAccount: () => delay(undefined),

  tryAnswer: async (request) => {
    // 둘러보기는 기록을 남기지 않는다. 채점만 한다
    const q = questions.find((it) => it.questionVersionId === request.questionVersionId);
    if (!q) throw new ApiError(404, "둘러보기에서 풀 수 있는 문제가 아니다");
    return delay<SubmissionResult>({
      submissionId: 0,
      correct: isCorrect(q.type, request.selected, q.answer),
      selected: request.selected,
      answer: q.answer,
      explanation: q.explanation,
      sourceUrl: q.sourceUrl,
      delayedCheck: false,
      record: null,
      retrievals: 0,
      review: null,
    });
  },

  me: () => delay({ id: 1, nickname: "완자", joinedOn: daysFromToday(-30), days: 31 }),

  // 목은 늘 로그인한 상태다. 로그인하지 않은 화면(레슨의 "문제로 확인하기")을 보려면 주소에 ?guest를 붙인다
  session: () =>
    delay(
      new URLSearchParams(window.location.search).has("guest")
        ? null
        : { id: 1, nickname: "완자", joinedOn: daysFromToday(-30), days: 31 },
    ),

  // 목에는 Play가 없다. 화면은 "Android 앱에서 결제" 안내를 보인다
  playConfig: () =>
    delay({
      enabled: true,
      packageName: "app.retrievo.twa",
      products: { monthly: "retrievo_monthly", yearly: "retrievo_yearly", pass3m: "retrievo_pass_3m" },
    }),
  claimPlayPurchase: () => Promise.reject(new ApiError(503, "목 API에서는 결제를 받지 않는다")),

  // 결제를 붙이기 전처럼 제한을 적용하지 않는 상태
  plan: () =>
    delay<MyPlan>({ plan: "FREE", until: null, enforced: false, full: true, freeLessonsPerUnit: 2, dailyGrading: 60 }),

  home: () => {
    const today = daysFromToday(0);
    const all = Object.values(progress);
    const { due, later } = reviewsToday();
    return delay<Home>({
      today,
      checksDone: checksDoneToday,
      checksTotal: checksDoneToday + due,
      checksLater: later,
      pace: pace(),
      streak: STREAK_UNTIL_YESTERDAY + (answersToday > 0 ? 1 : 0),
      activeDates: weekDates(today).filter((d) => d < today || (d === today && answersToday > 0)),
      learned: all.filter((p) => p.best >= 1).length,
      longTerm: all.filter((p) => p.best >= 4).length,
      retrievals,
      // 예시 값: 이번 주의 지난 날은 정해 둔 수만큼, 오늘은 실제로 낸 답과 복습 수
      weekSolved: weekDates(today)
        .map((date, i) => {
          if (date === today) {
            return { date, count: answersToday, reviews: checksDoneToday, cleared: due === 0, lessonGoal: paceLessons };
          }
          const reviews = date < today ? [9, 16, 6, 20, 12, 14, 8][i] : 0;
          return { date, count: reviews, reviews, cleared: i % 3 !== 1, lessonGoal: 1 };
        })
        .filter((d) => d.count > 0),
      recall: { correct: 23 + checksCorrectToday, total: 28 + checksDoneToday },
      weakQuestions: [
        {
          coreQuestionId: 504,
          lessonKey: "optimistic-lock",
          lessonTitle: "낙관적 락",
          anchor: "q1",
          text: "낙관적 락은 충돌을 어떻게 알아채나요?",
          misses: 2,
          total: 3,
          lastMissedOn: daysFromToday(-1),
        },
        {
          coreQuestionId: 502,
          lessonKey: "transactional-proxy",
          lessonTitle: "@Transactional 자기 호출",
          anchor: "q2",
          text: "같은 클래스 안에서 부르면 왜 트랜잭션이 걸리지 않나요?",
          misses: 1,
          total: 2,
          lastMissedOn: daysFromToday(-4),
        },
        {
          coreQuestionId: 503,
          lessonKey: "isolation-level",
          lessonTitle: "격리 수준과 팬텀 리드",
          anchor: "q1",
          text: "REPEATABLE READ는 무엇을 막고 무엇을 막지 못하나요?",
          misses: 1,
          total: 3,
          lastMissedOn: daysFromToday(-9),
        },
      ],
    });
  },

  choosePace: (lessons) => {
    if (!Number.isInteger(lessons) || lessons < 1 || lessons > DEFAULT_PACE.maxLessons) {
      return Promise.reject(new ApiError(400, "하루 레슨 수는 1~5개다"));
    }
    paceLessons = lessons;
    return delay(pace());
  },

  addStudyTime: (seconds) => {
    studySecondsToday += seconds;
    return delay(undefined);
  },

  report: () => {
    // 예시 기록. 실제 값은 백엔드가 풀이·확인 기록에서 센다
    const activity: DayActivity[] = [];
    for (let i = 0; i < 53 * 7; i++) {
      const pattern = (i * 7 + 3) % 11;
      if (i === 0 ? answersToday > 0 : i < 40 ? pattern < 7 : pattern < 4) {
        const reviews = i === 0 ? checksDoneToday : 1 + ((i * 5) % 12);
        activity.push({
          date: daysFromToday(-i),
          count: i === 0 ? answersToday : reviews,
          reviews,
          cleared: i === 0 ? reviewsToday().due === 0 : i % 3 !== 1,
          lessonGoal: i === 0 ? paceLessons : 1,
        });
      }
    }
    return delay<Report>({
      today: daysFromToday(0),
      curve: {
        learnedDay: { correct: 118, total: 137 },
        day1: { correct: 52, total: 61 },
        day3: { correct: 31, total: 43 },
        day7: { correct: 22, total: 36 },
        day18: { correct: 13, total: 24 },
      },
      activity: activity.reverse(),
      // 예시 값: 답을 낸 지난 날마다 정해 둔 시간, 오늘은 실제로 잰 시간
      studyTime: [
        ...activity
          .filter((a) => a.date !== daysFromToday(0))
          .map((a) => ({ date: a.date, seconds: 420 + ((a.reviews * 97) % 1500) })),
        { date: daysFromToday(0), seconds: studySecondsToday },
      ].filter((d) => d.seconds > 0),
      unitRecall: [
        { unit: "JPA", correct: 9, total: 12 },
        { unit: "Spring", correct: 6, total: 7 },
        { unit: "DB", correct: 5, total: 8 },
        { unit: "네트워크", correct: 3, total: 3 },
      ],
    });
  },

  submit: async (request) => {
    const existing = submitted.get(request.clientSubmissionId);
    if (existing) return delay(existing);

    const q = questions.find((it) => it.questionVersionId === request.questionVersionId);
    if (!q) throw new Error("없는 문제다");

    const correct = isCorrect(q.type, request.selected, q.answer);
    lastSeen.set(q.questionVersionId, seenClock++);
    answersToday += 1;
    retrievals += 1;
    const before = progress[q.conceptId]?.best ?? 0;
    let review: ReviewNext | null = null;
    if (request.mode === "LESSON") recordLessonAnswer(q, correct);
    else if (request.mode === "REVIEW") {
      const target = reviews.find((r) => !r.done && r.problemId === q.questionVersionId);
      if (!target) throw new ApiError(409, "이 질문은 오늘 복습이 예정되어 있지 않다");
      review = recordReview(target, correct);
    }
    // PRACTICE는 기록만 하고 일정을 바꾸지 않는다

    const result: SubmissionResult = {
      submissionId: nextSubmissionId++,
      correct,
      selected: request.selected,
      answer: q.answer,
      explanation: q.explanation,
      sourceUrl: q.sourceUrl,
      delayedCheck: request.mode === "REVIEW",
      record: (progress[q.conceptId]?.best ?? 0) > before ? { before, after: progress[q.conceptId].best } : null,
      retrievals,
      review,
    };
    submitted.set(request.clientSubmissionId, result);
    return delay(result);
  },
  adminMetrics: () => delay(mockAdminMetrics),
  // 보낸 의견은 새로 고칠 때까지 운영 화면의 목록 맨 위에 남는다
  sendFeedback: async (request) => {
    const app = request.surface === "APP";
    mockFeedback.unshift({
      id: Math.max(0, ...mockFeedback.map((f) => f.id)) + 1,
      createdAt: new Date().toISOString(),
      surface: request.surface,
      category: request.category ?? "OTHER",
      lessonKey: app ? null : request.lessonKey ? `dev/${request.lessonKey}` : "dev/jpa-n-plus-1",
      lessonTitle: app ? null : "N+1 문제",
      section: app ? null : (request.section ?? "q1"),
      questionKey: request.questionVersionId ? `dev/jpa-n-plus-1/question-${request.questionVersionId}` : null,
      coreQuestionKey: request.coreQuestionId ? `dev/jpa-n-plus-1/q${request.coreQuestionId}` : null,
      targetText: app ? null : request.context?.["문제"] ?? request.context?.["질문"] ?? "N+1 문제",
      message: request.message.trim(),
      context: request.context ?? {},
      status: "OPEN",
      resolvedAt: null,
      reply: null,
    });
    await delay(undefined);
  },
  // 주소에 ?ask=DAY3, ?ask=DAY18을 붙이면 그때의 질문을 한 번 묻는다
  feedbackAsk: () => {
    const ask = new URLSearchParams(window.location.search).get("ask");
    return delay((ask === "DAY3" || ask === "DAY18") && !mockAsked.has(ask) ? ask : null);
  },
  feedbackAsked: async (moment) => {
    mockAsked.add(moment);
    await delay(undefined);
  },
  myFeedback: () => delay(mockFeedback.map((f) => ({ ...f }))),
  adminFeedback: ({ status, category, page, size = 30 }) => {
    const sorted = [...mockFeedback].sort((a, b) => Number(b.status === "OPEN") - Number(a.status === "OPEN") || b.createdAt.localeCompare(a.createdAt));
    const inCategory = sorted.filter((f) => !category || f.category === category);
    const open = inCategory.filter((f) => f.status === "OPEN").length;
    const shown = inCategory.filter((f) => status === "ALL" || (status === "OPEN") === (f.status === "OPEN"));
    return delay({
      rows: shown.slice((page - 1) * size, page * size).map((f) => ({ ...f })),
      total: shown.length,
      open,
      closed: inCategory.length - open,
      page,
      pageSize: size,
    });
  },
  markFeedback: async (id, status, reply) => {
    const row = mockFeedback.find((f) => f.id === id);
    if (!row) throw new ApiError(404, "Not Found");
    row.status = status;
    row.resolvedAt = status === "OPEN" ? null : new Date().toISOString();
    row.reply = status === "OPEN" ? null : reply?.trim() || null;
    if (status === "OPEN") row.changes = null;
    await delay(undefined);
  },

  adminContent: () => delay(mockContent()),

  // 채점만 한다. 기록은 건드리지 않는다
  adminAnswer: async (request) => {
    const q = questions.find((it) => it.questionVersionId === request.questionVersionId);
    if (!q) throw new ApiError(404, "자동 채점하는 문제가 아니다");
    return delay<SubmissionResult>({
      submissionId: 0,
      correct: isCorrect(q.type, request.selected, q.answer),
      selected: request.selected,
      answer: q.answer,
      explanation: q.explanation,
      sourceUrl: q.sourceUrl,
      delayedCheck: false,
      record: null,
      retrievals: 0,
      review: null,
    });
  },

  adminExplain: async (request) => {
    const target = reviews.find((r) => r.item.coreQuestionId === request.coreQuestionId);
    if (!target) throw new ApiError(404, "없는 질문이다");
    const answer = request.answer ?? "";
    if (answer.includes("채점 실패")) {
      await delay(null);
      throw new ApiError(503, "지금은 채점할 수 없다");
    }
    const lines = target.item.blanks ?? [];
    const points = request.blankInputs
      ? (blankPoints({ blanks: lines }) ?? []).map((point, i) => ({
          point: lines[i],
          included: (request.blankHints?.[i] ?? 0) <= freeHints(false) && gradePoint(point, request.blankInputs?.[i] ?? [], 0).right.every(Boolean),
          comment: "",
        }))
      : target.points.map((point, i) => {
          const included = request.selfChecks ? request.selfChecks[i] === true : target.keywords[i].some((k) => answer.includes(k));
          const comment = request.selfChecks ? "" : included ? "답에 이 내용이 들어 있어요." : "이 내용은 답에서 찾지 못했어요.";
          return { point, included, comment };
        });
    const result: ExplanationResult = {
      id: 0,
      passed: points.every((p) => p.included),
      method: request.blankInputs ? "BLANK" : request.selfChecks ? "SELF" : "AI",
      points,
      modelAnswer: target.modelAnswer,
      lessonKey: target.item.lessonKey,
      lessonTitle: target.item.lessonTitle,
      anchor: target.item.anchor,
      review: null,
      record: null,
    };
    return new Promise((resolve) => setTimeout(() => resolve(result), request.answer ? 1200 : 150));
  },
};

/** 관리자의 콘텐츠 둘러보기에 주는 예시: 레슨마다 복습 예시의 질문과 문제 예시를 묶는다. 키는 예시 의견(mockAdmin.ts)과 맞춘다 */
function mockContent(): AdminLesson[] {
  return lessons.map((lesson) => {
    const key = `dev/${lesson.key}`;
    const cores = reviews.filter((r) => r.item.lessonKey === lesson.key);
    return {
      id: lesson.id,
      key,
      slug: lesson.key,
      unit: lesson.unit,
      title: lesson.title,
      concepts: [...new Set(questions.filter((q) => q.lessonId === lesson.id).map((q) => conceptNames[q.conceptId] ?? "개념"))],
      coreQuestions: cores.map((r) => ({
        id: r.item.coreQuestionId,
        key: `${key}/${r.item.anchor}`,
        anchor: r.item.anchor,
        text: r.item.text,
        answer: r.modelAnswer || null,
        points: r.points.length > 0 ? r.points : null,
        blanks: r.item.blanks ?? null,
        active: true,
      })),
      problems: questions
        .filter((q) => q.lessonId === lesson.id)
        .map((q, i) => {
          const core = cores.find((r) => r.problemId === q.questionVersionId) ?? (i === 0 ? cores[0] : undefined);
          return {
            ...view(q),
            key: q.questionVersionId === 101 ? `${key}/lazy-loop-count` : `${key}/p${q.questionVersionId}`,
            coreQuestionKey: core ? `${key}/${core.item.anchor}` : null,
            purpose: "JUDGMENT" as const,
            status: "REVIEWED" as const,
            lessonDay: !cores.some((r) => r.problemId === q.questionVersionId),
            concept: conceptNames[q.conceptId] ?? "개념",
            difficulty: 1,
            versionNo: 1,
            answer: q.answer,
            explanation: q.explanation,
            sourceUrl: q.sourceUrl,
            checklist: null,
          };
        }),
    };
  });
}

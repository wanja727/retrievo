/*
 * 백엔드 API 응답·요청 형식. backend의 record와 같게 둔다.
 * - QuestionView: content/QuestionView.java
 * - ConceptStatus: learning/DelayedCheckController
 * - ReviewItem, TodayReviews, ReviewApplication: learning/ReviewController. 핵심 질문 단위의 복습 (ADR-027)
 * - ExplanationRequest, ExplanationResult, AnswerKey: learning/ExplanationService
 * - QuestionCard: learning/ReviewController.Card. 카드 복습 (lib/cards.ts)
 * - LessonSummary, LessonDetail: content/LessonQueryService
 * - Report: learning/ReportController.Report
 * - Home: learning/HomeController.Home. 오늘 화면의 값이다. 계산은 lib/home.ts, 성장 값의 뜻은 lib/memory.ts (ADR-025)
 * - Me: auth/MeController.Me
 * - SubmitRequest / SubmissionResult: learning/SubmitRequest.java, learning/SubmissionResult.java
 * - AdminMetrics: admin/AdminMetrics.java. 운영 지표 화면(/admin)만 쓴다
 */

export type QuestionType = "MULTIPLE_CHOICE" | "OX" | "CODE_PREDICT" | "LINE_PICK" | "DESCRIPTIVE";


/** LESSON: 레슨. REVIEW: 오늘 예정된 핵심 질문의 복습에 문제로 답하기. PRACTICE: 연습. 일정은 바뀌지 않는다 */
export type SubmissionMode = "LESSON" | "REVIEW" | "PRACTICE";

/** 답을 내기 전에 보여주는 문제. 정답과 해설은 담지 않는다 (답 먼저) */
export interface QuestionView {
  questionVersionId: number;
  conceptId: number;
  type: QuestionType;
  body: string;
  code: string | null;
  choices: string[] | null;
}

/** 확인 방식. PROBLEM: 문제를 푼다 (포인트를 아직 적지 않은 질문에만 나온다). BLANKS: 빈칸 문장의 빈칸에 낱말을 적는다. EXPLAIN: 말이나 글로 답한다 (빈칸 문장이 없는 질문에만 나온다) */
export type ReviewKind = "PROBLEM" | "EXPLAIN" | "BLANKS";

/**
 * 오늘 복습할 핵심 질문 하나 (ADR-027). 배운 날부터 1일, 3일, 7일, 18일 뒤에 묻는다.
 * 포인트와 모범 답은 여기 없다. 답을 낸 뒤에 받는다
 */
export interface ReviewItem {
  coreQuestionId: number;
  lessonKey: string;
  lessonTitle: string;
  /** 레슨 페이지에서 이 질문의 구간 id (예: q2). 놓쳤을 때 다시 읽을 곳 */
  anchor: string;
  text: string;
  kind: ReviewKind;
  /** 졸업 확인(마지막 복습)인지 */
  last: boolean;
  /** 두 번 연속 놓친 질문. 묻기 전에 레슨의 그 구간을 다시 읽게 한다 */
  relearn: boolean;
  dueDate: string;
  /** kind가 PROBLEM일 때만 */
  problem: QuestionView | null;
  /** kind가 BLANKS일 때만. 빈칸 문장({답|다른 답} 표시가 든 줄, lib/blanks.ts). 적는 동안 맞은 칸을 알려 주려고 답이 함께 온다 */
  blanks?: string[] | null;
}

export interface TodayReviews {
  /** 오늘 복습할 질문. 하루 한도까지만 온다 */
  items: ReviewItem[];
  /** 복습할 때가 되었지만 한도를 넘어 다음 날로 넘긴 질문 수 */
  later: number;
  /** 오늘 이미 복습한 질문 수 */
  doneToday: number;
}

/** 핵심 질문을 모두 답한 뒤에 푸는 적용 문제. 오늘 통과한 질문(text)의 안 푼 문제다. 답은 PRACTICE로 낸다 */
export interface ReviewApplication {
  coreQuestionId: number;
  lessonKey: string;
  lessonTitle: string;
  anchor: string;
  text: string;
  problem: QuestionView;
}

/** 복습이 일정에 반영된 뒤의 상태. dueDate는 다음 복습 날이고 졸업했으면 null */
export interface ReviewNext {
  stage: number;
  dueDate: string | null;
  graduated: boolean;
  /** 두 번 연속 놓쳤다. 다음에 묻기 전에 그 구간을 다시 읽게 한다 */
  relearn: boolean;
}

/** 포인트 하나의 판정. comment는 채점한 모델의 한 문장이고, 스스로 체크했으면 빈 글이다 */
export interface PointView {
  point: string;
  included: boolean;
  comment: string;
}

/** 설명 답 제출. answer(글이나 말로 한 답)와 selfChecks(포인트마다 스스로 체크한 값) 가운데 하나만 보낸다 */
export interface ExplanationRequest {
  clientSubmissionId: string;
  coreQuestionId: number;
  answer?: string;
  selfChecks?: boolean[];
  /** 빈칸 채우기: 줄마다 빈칸에 적은 말. blankHints(줄마다 본 힌트 단계, 0이면 보지 않음)와 함께 보낸다 */
  blankInputs?: string[][];
  blankHints?: number[];
  /** 면접 대비 연습이다. 복습이 오늘 예정된 질문이어도 일정에 반영하지 않는다 */
  practice?: boolean;
}

/** 설명 답의 결과. 모든 포인트가 들어 있어야 통과다 */
export interface ExplanationResult {
  id: number;
  passed: boolean;
  /** AI: 글이나 말로 답하고 모델이 채점. SELF: 스스로 체크. BLANK: 빈칸에 적은 말을 정해 둔 답과 견줌 (points는 줄마다의 판정) */
  method: "AI" | "SELF" | "BLANK";
  /** 채점한 그대로의 판정 */
  points: PointView[];
  modelAnswer: string;
  lessonKey: string;
  lessonTitle: string;
  anchor: string;
  /** 이 답이 복습으로 일정에 반영되었으면 그 뒤의 일정. 연습이면 null */
  review: ReviewNext | null;
  /** 이 답으로 레슨의 기억 기록이 늘었으면 전과 후 */
  record: { before: number; after: number } | null;
}

/** 머릿속으로 답한 뒤 스스로 체크할 때 보는 포인트와 모범 답 */
export interface AnswerKey {
  points: string[];
  modelAnswer: string;
}

/**
 * 카드 복습의 카드 한 장: 배운 핵심 질문과 그 답. 앞면은 text, 뒷면은 points와 modelAnswer다.
 * 화면은 질문을 먼저 보이고, 눌러야 뒷면을 보인다
 */
export interface QuestionCard {
  coreQuestionId: number;
  lessonKey: string;
  lessonTitle: string;
  /** 과정 이름. 과정별로 골라 볼 때 쓴다 */
  unit: string;
  /** 레슨 페이지에서 이 질문의 구간 id */
  anchor: string;
  text: string;
  points: string[];
  /**
   * 빈칸 채우기 카드의 줄. 빈칸은 {답|받아 줄 다른 답}으로 표시돼 있다 (lib/blanks.ts).
   * 문제 파일의 coreQuestions[].blanks에서 온다. 적지 않은 질문은 null이고 뒤집는 카드로 낸다
   */
  blanks: string[] | null;
  modelAnswer: string;
  /** 최근 30일의 복습에서 놓친 적이 있는 질문. 카드 복습은 이런 질문을 먼저 낸다 */
  weak: boolean;
  /** 그 30일 안에서 마지막으로 놓친 날(YYYY-MM-DD). 놓친 적이 없으면 null. "최근에 놓친 질문" 모음이 쓴다 */
  missedOn: string | null;
  /** 이 질문을 배운 날(YYYY-MM-DD). "최근에 배운 레슨" 모음이 쓴다 */
  learnedOn: string;
  /** 다시 볼 카드로 표시해 둔 질문 (2026-12-13). 서버에 저장해서 다른 기기에서도 보인다. "다시 볼 카드" 모음이 쓴다 */
  marked: boolean;
}

/** 풀어 본 개념의 진행 상태 */
export interface ConceptStatus {
  conceptId: number;
  conceptName: string;
  lessonId: number;
  lessonTitle: string;
  /** 통과한 확인 수. 0 = 배우는 중, 4 = 졸업 */
  stage: number;
  graduated: boolean;
  learnedOn: string | null;
  dueDate: string | null;
  graduatedAt: string | null;
  /** 지금까지 도달한 가장 높은 단계(0~4). 틀려서 stage가 내려가도 이 값은 줄지 않는다 */
  bestStage: number;
}

export interface LessonSummary {
  id: number;
  /** dev-lessons의 레슨 slug. 레슨 본문 주소에 쓴다 */
  key: string;
  unit: string;
  title: string;
  questionCount: number;
  /** 과정(unit) 안에서 이 레슨의 순서(1부터). 무료 요금제는 앞쪽 몇 레슨만 복습한다 */
  orderInUnit: number;
}

/** 레슨 하나. 본문은 앱이 빌드 때 dev-lessons 자료로 그린다 (/lessons/[slug]). 서버가 주는 steps는 쓰지 않는다 */
export type LessonDetail = LessonSummary;

/** "나" 화면의 프로필. joinedOn은 가입한 서비스 날짜, days는 가입한 날을 1일째로 센 오늘 */
export interface Me {
  id: number;
  nickname: string;
  joinedOn: string;
  days: number;
}

/** 맞힌 수와 전체 수. 비율은 화면이 계산한다 (표본이 적은지 함께 보여주려고) */
export interface Rate {
  correct: number;
  total: number;
}

/**
 * 답을 낸 날 하루 (learning/DayActivity.Day). count: 그날 낸 답 수. reviews: 그 가운데 일정에 반영된 복습 수.
 * cleared: 그날 복습을 남기지 않았다 (기다리던 질문을 모두 했거나 하루 한도를 채웠다. 복습할 것이 없던 날도 true).
 * lessonGoal: 그날 배우기로 한 새 레슨 수 (그날 쓰던 하루 학습량). 이 값을 모르는 서버(배포가 엇갈린 잠깐)는 주지 않고, 그때는 1개로 본다.
 * 화면에 그리는 법은 lib/activity.ts
 */
export interface DayActivity {
  date: string;
  count: number;
  reviews: number;
  cleared: boolean;
  lessonGoal?: number;
}

/**
 * 하루 학습량 (learning/StudyPace.java). 고르는 것은 하루에 배울 새 레슨 수 하나이고, 복습 한도는 레슨 하나에 reviewsPerLesson개로 따라 정해진다.
 * maxLessons: 고를 수 있는 가장 큰 레슨 수
 */
export interface Pace {
  lessons: number;
  reviewLimit: number;
  reviewsPerLesson: number;
  maxLessons: number;
}

/** 서버가 학습량을 주지 않을 때(배포가 엇갈린 잠깐) 쓰는 값. 고를 수 있게 되기 전의 학습량과 같다 */
export const DEFAULT_PACE: Pace = { lessons: 1, reviewLimit: 20, reviewsPerLesson: 20, maxLessons: 5 };

/** 최근 30일의 복습에서 놓친 핵심 질문. misses: 놓친 횟수, total: 그 기간에 복습한 횟수 */
export interface WeakQuestion {
  coreQuestionId: number;
  lessonKey: string;
  lessonTitle: string;
  /** 레슨 페이지에서 이 질문의 구간 id */
  anchor: string;
  text: string;
  misses: number;
  total: number;
  lastMissedOn: string;
}

/** 과정 하나의 최근 30일 복습 통과 수와 전체 수 */
export interface UnitRecall extends Rate {
  unit: string;
}

/** 기록 화면. 모두 실제 풀이·확인 기록에서 센 값이다 */
export interface Report {
  today: string;
  /** 배운 날(레슨에서 처음 낸 답)의 정답률과 1일, 3일, 7일, 18일 복습의 통과율 */
  curve: { learnedDay: Rate; day1: Rate; day3: Rate; day7: Rate; day18: Rate };
  /** 최근 53주 동안 답을 낸 날. 답이 없는 날은 빠진다 */
  activity: DayActivity[];
  /** 많이 놓친 것부터, 같으면 최근에 놓친 것부터 5개까지 */
  /** 최근 30일에 복습한 과정만, 과정 순서대로 */
  unitRecall: UnitRecall[];
  /** 최근 53주 동안 날마다 학습한 시간(초). 화면이 잰 값이고(lib/studyClock.ts) 없는 날은 빠진다. 2026-12-12부터 쌓인다 */
  studyTime: { date: string; seconds: number }[];
}

/** 오늘 화면. 오늘 복습의 진행, 쌓이는 값들, 이번 주에 낸 답과 최근 기억률. 확인은 핵심 질문 단위의 복습이다 */
export interface Home {
  today: string;
  /** 오늘 끝낸 확인 수 */
  checksDone: number;
  /** 오늘 확인 전체: 끝낸 것과 남은 것 */
  checksTotal: number;
  /** 복습할 때가 되었지만 하루 한도를 넘어 다음 날로 넘긴 수. 원하면 오늘 더 할 수 있다. 모르는 서버는 주지 않는다 */
  checksLater?: number;
  /** 오늘 쓰는 하루 학습량. 모르는 서버는 주지 않는다 (DEFAULT_PACE로 본다) */
  pace?: Pace;
  /** 답을 낸 날이 이어진 일수. 오늘 아직 답을 내지 않았으면 어제까지 센 값 */
  streak: number;
  /** 이번 주(월~일) 가운데 답을 낸 날 */
  activeDates: string[];
  /** 배움을 마친 개념 수 (bestStage 1 이상) */
  learned: number;
  /** 장기 기억이 된 개념 수 (모든 질문이 마지막 복습까지 통과) */
  longTerm: number;
  /** 지금까지 낸 답 수 */
  retrievals: number;
  /** 이번 주(월~일)에 답을 낸 날. 답이 없는 날은 빠진다 */
  weekSolved: DayActivity[];
  /** 최근 30일의 복습에서 놓친 질문. 많이 놓친 것부터 5개까지. 이 값을 모르는 서버(배포가 엇갈린 잠깐)는 주지 않는다 */
  weakQuestions?: WeakQuestion[];
  /** 최근 30일 동안 복습에서 통과한 수와 전체 수 */
  recall: Rate;
}

export interface SubmitRequest {
  /** 화면이 문제마다 만드는 UUID. 같은 값으로 다시 보내면 처음 결과를 돌려받는다 */
  clientSubmissionId: string;
  questionVersionId: number;
  /** 객관식·코드 예측: 보기 번호(1부터). OX: O 또는 X. 줄 고르기: "4" 또는 "7,8" */
  selected: string;
  mode: SubmissionMode;
}

/** 답을 낸 뒤에야 받는 결과. 정답과 해설은 여기서 처음 보인다 */
export interface SubmissionResult {
  submissionId: number;
  correct: boolean;
  selected: string;
  answer: string;
  explanation: string;
  sourceUrl: string | null;
  delayedCheck: boolean;
  /** 이 답으로 기억 기록(bestStage)이 늘었으면 전과 후. 늘지 않았으면 null */
  record: { before: number; after: number } | null;
  /** 지금까지 낸 답 수. 이 답을 포함한다 */
  retrievals: number;
  /** 이 답이 핵심 질문의 복습으로 일정에 반영되었으면 그 뒤의 일정 */
  review: ReviewNext | null;
}

/** 전체와 최근 7일(오늘 포함) */
export interface AdminCount {
  total: number;
  recent: number;
}

/** eligible: 잴 수 있는 사람(확인할 날이 지났다). returned: 그 가운데 다시 답을 낸 사람 */
export interface AdminRate {
  returned: number;
  eligible: number;
}

/** 처음 배운 날이 weekStart(월요일)부터 한 주 안인 사람들 */
export interface AdminCohort {
  weekStart: string;
  learners: number;
  day1: AdminRate;
  day7: AdminRate;
}

export interface AdminModelUsage {
  model: string;
  answers: number;
  inputTokens: number;
  outputTokens: number;
  /** 단가를 모르는 모델이면 null */
  costWon: number | null;
}

/** 서비스 날짜 하루의 숫자. active, joined는 관리자를 뺀 사람 수, graded와 costWon은 모든 사용자의 AI 채점 */
export interface AdminDay {
  date: string;
  active: number;
  joined: number;
  graded: number;
  costWon: number;
}

/** 운영 지표 (admin/AdminMetrics.Metrics). 날짜는 서비스 날짜(KST 04시 경계) */
export interface AdminMetrics {
  generatedAt: string;
  today: string;
  /** 이번 주 월요일 */
  weekStart: string;
  /** "최근 7일"의 첫날 */
  recentFrom: string;
  /** 학습 지표에서 뺀 관리자 계정 수 */
  excludedAdmins: number;
  users: { total: number; joinedRecent: number; today: number; thisWeek: number };
  /** 최근 30일을 오래된 날부터 하루씩 */
  daily: AdminDay[];
  retention: { day1: AdminRate; day7: AdminRate; cohorts: AdminCohort[] };
  learning: { lessons: AdminCount; reviews: AdminCount; reviewsPassed: AdminCount; graduated: AdminCount };
  grading: {
    answers: AdminCount;
    today: number;
    inputTokens: number;
    outputTokens: number;
    costWon: number;
    costWonRecent: number;
    models: AdminModelUsage[];
    /** 모델을 부를 수 없어 채점하지 못한 답 */
    failed: AdminCount;
    /** 하루 채점 한도를 넘어 막은 답 */
    limited: AdminCount;
  };
}

export interface RetrievoApi {
  /**
   * 오늘 복습할 핵심 질문. extra를 주면 하루 한도와 상관없이 그만큼 더 받는다 (한도를 채운 뒤의 "더 하기").
   * 더 받는 것도 복습할 때가 된 질문뿐이다
   */
  todayReviews(extra?: number): Promise<TodayReviews>;
  /** 핵심 질문을 모두 답한 뒤에 낼 적용 문제. 하루 3개까지, 오늘 푼 것을 빼고 온다. 낼 것이 없으면 빈 목록이다 */
  reviewApplications(): Promise<ReviewApplication[]>;
  /** 핵심 질문에 직접 답한 것을 채점한다. 채점할 수 없으면 ApiError 503, 하루 한도를 넘으면 429 */
  explain(request: ExplanationRequest): Promise<ExplanationResult>;
  /** 스스로 체크할 때 보는 포인트와 모범 답 */
  answerKey(coreQuestionId: number): Promise<AnswerKey>;
  /** 카드 복습에 낼 카드 전부: 배운 질문 가운데 포인트와 모범 답이 있는 것 */
  cards(): Promise<QuestionCard[]>;
  /** 카드를 다시 볼 카드로 표시하거나(on) 표시를 끈다. 책갈피일 뿐 복습 일정은 바뀌지 않는다 */
  markCard(coreQuestionId: number, on: boolean): Promise<void>;
  lessons(): Promise<LessonSummary[]>;
  lesson(lessonId: number): Promise<LessonDetail>;
  /** 레슨의 판정 문제. 정답과 해설은 담지 않는다 */
  lessonQuestions(lessonId: number): Promise<QuestionView[]>;
  /** 풀어 본 개념의 진행 상태 */
  concepts(): Promise<ConceptStatus[]>;
  /** 연습할 문제 하나. 배운 개념만. 아직 안 푼 문제나 가장 오래전에 푼 문제라 방금 틀린 문제와 다르다 (ADR-021) */
  practiceQuestion(conceptId: number): Promise<QuestionView>;
  report(): Promise<Report>;
  /** 화면이 잰 학습 시간(초)을 오늘의 합계에 더한다. 한 번에 300초까지 (learning/StudyTimeController.java) */
  addStudyTime(seconds: number): Promise<void>;
  /** 오늘 화면의 진행과 쌓인 값 */
  home(): Promise<Home>;
  /** 하루 학습량을 고른다. 오늘부터 쓰고, 지난 날의 기록은 그대로다 (learning/StudyPaceController.java) */
  choosePace(lessons: number): Promise<Pace>;
  me(): Promise<Me>;
  /** 로그인했으면 내 프로필, 아니면 null. me와 달리 로그인 화면으로 보내지 않는다 (로그인 없이 읽는 레슨 화면) */
  session(): Promise<Me | null>;
  /** 내 요금제와 무료 범위 (plan/PlanController.java) */
  plan(): Promise<MyPlan>;
  /** 결제 설정: 받는지, 앱 패키지, Play에 물어볼 상품 id (plan/PlayController.java) */
  playConfig(): Promise<PlayConfig>;
  /** Play 결제를 마친 구매(또는 복원할 구매)를 서버가 확인하고 이용권으로 만든다. 바뀐 요금제를 돌려준다 */
  claimPlayPurchase(request: { productId: string; purchaseToken: string }): Promise<MyPlan>;
  /** 서버가 복습 알림을 보낼 수 있는지와, 브라우저가 구독할 때 쓰는 공개 키. 로그인 없이 받는다 */
  pushConfig(): Promise<PushConfig>;
  /** 내 알림 설정. 한 번도 켜지 않았으면 꺼짐과 기본 시각 */
  reminder(): Promise<ReminderSetting>;
  saveReminder(setting: ReminderSetting): Promise<ReminderSetting>;
  /** 내 브라우저에 시험 알림을 보낸다. sent는 닿은 브라우저 수 */
  testReminder(): Promise<{ sent: number }>;
  /** 이 브라우저의 구독을 내 것으로 저장한다. 이미 있으면 그대로다 */
  addPushSubscription(subscription: PushSubscriptionKeys): Promise<void>;
  removePushSubscription(endpoint: string): Promise<void>;
  logout(): Promise<void>;
  /** 계정과 학습 기록을 모두 지운다. 되돌릴 수 없다 */
  deleteAccount(): Promise<void>;
  submit(request: SubmitRequest): Promise<SubmissionResult>;
  /** 로그인 없이 둘러보기: 레슨의 배운 날 문제를 채점만 하고 저장하지 않는다 (learning/TryController.java) */
  tryAnswer(request: TryRequest): Promise<SubmissionResult>;
  /** 운영 지표. 관리자가 아니면 ApiError 404 (admin/AdminController.java) */
  adminMetrics(): Promise<AdminMetrics>;
  /** 레슨 본문이나 문제에 의견을 남긴다. 하루에 보낼 수 있는 수를 넘으면 ApiError 429 (feedback/FeedbackController.java) */
  sendFeedback(request: FeedbackRequest): Promise<void>;
  /** 지금 써 보니 어땠는지 물을 때. 물을 것이 없으면 null */
  feedbackAsk(): Promise<AskMoment | null>;
  /** 물었다고 남긴다. 때마다 한 번만 묻는다 */
  feedbackAsked(moment: AskMoment): Promise<void>;
  /** 내가 보낸 의견과 처리한 결과. 새 것부터 */
  myFeedback(): Promise<MyFeedback[]>;
  /** 학습자가 남긴 의견 한 페이지. 아직 보지 않은 것부터. 관리자가 아니면 ApiError 404 (admin/AdminFeedbackController.java) */
  adminFeedback(query: FeedbackQuery): Promise<FeedbackPage>;
  /** 의견의 상태를 바꾸고 보낸 사람에게 보여 줄 답을 단다 (없어도 된다). 다시 열면 답도 지워진다. 관리자가 아니면 ApiError 404 */
  markFeedback(id: number, status: FeedbackStatus, reply: string | null): Promise<void>;
  /** 모든 레슨의 핵심 질문과 문제. 관리자가 아니면 ApiError 404 (learning/ContentPreviewController.java) */
  adminContent(): Promise<AdminLesson[]>;
  /** 관리자가 문제를 풀어 본다. 채점만 하고 기록하지 않는다. 숨긴 문제도 채점한다 */
  adminAnswer(request: TryRequest): Promise<SubmissionResult>;
  /** 관리자가 핵심 질문에 답해 본다 (빈칸, 스스로 체크, 글). 채점만 하고 기록하지 않는다. 결과의 id는 0이다 */
  adminExplain(request: ExplanationRequest): Promise<ExplanationResult>;
}

/** 관리자의 콘텐츠 둘러보기가 받는 레슨 하나 (learning/ContentPreview.java). key는 "주제/레슨", slug는 레슨 화면의 주소 */
export interface AdminLesson {
  id: number;
  key: string;
  slug: string;
  unit: string;
  title: string;
  /** 문제 파일의 concepts에 적은 개념의 이름 */
  concepts: string[];
  coreQuestions: AdminCoreQuestion[];
  problems: AdminProblem[];
}

/** key는 "주제/레슨/q1", anchor는 q1. answer, points, blanks는 적지 않았으면 null. active가 false면 꺼진 질문이다 */
export interface AdminCoreQuestion {
  id: number;
  key: string;
  anchor: string;
  text: string;
  answer: string | null;
  points: string[] | null;
  blanks: string[] | null;
  active: boolean;
}

/** 문제의 지금 버전과 정답. coreQuestionKey: 이 문제가 나온 핵심 질문. lessonDay: 배운 날에 푸는 문제 (아니면 복습에만 낸다) */
export interface AdminProblem extends QuestionView {
  key: string;
  coreQuestionKey: string | null;
  purpose: "JUDGMENT" | "PRACTICE";
  status: "DRAFT" | "REVIEWED" | "HIDDEN";
  lessonDay: boolean;
  /** 개념의 이름 */
  concept: string;
  /** 1~3 */
  difficulty: number;
  /** 내용을 고친 횟수 + 1 */
  versionNo: number;
  answer: string | null;
  explanation: string | null;
  sourceUrl: string | null;
  checklist: string[] | null;
}

/**
 * 의견을 적은 자리. LESSON: 레슨 본문의 구역. LESSON_QUIZ: 본문 안의 문제(먼저 예측해 보기, 확인).
 * PROBLEM: 보기를 고르는 문제. BLANKS: 빈칸 채우기. EXPLAIN: 말이나 글로 답하기. CARD: 카드 복습
 */
export type FeedbackSurface = "LESSON" | "LESSON_QUIZ" | "PROBLEM" | "BLANKS" | "EXPLAIN" | "CARD" | "APP";

/** 레슨과 상관없는 의견(surface APP)의 갈래. 꼭 하나를 고른다 */
export type AppFeedbackCategory = "SERVICE" | "LESSON_REQUEST" | "INTERVIEW";

/** 복습을 마친 화면에서 써 보니 어땠는지 묻는 때. DAY3: 첫 3일 복습 뒤. DAY18: 레슨 하나를 졸업한 뒤 (feedback/FeedbackAsks.java) */
export type AskMoment = "DAY3" | "DAY18";

/** 학습자가 고르는 갈래. 레슨과 문제에서 고르지 않으면 OTHER. 화면의 말은 lib/feedback.ts */
export type FeedbackCategory = "WRONG" | "UNCLEAR" | "GRADING" | "SCREEN" | "OTHER" | AppFeedbackCategory;

/** OPEN: 아직 보지 않았다. DONE: 반영했다. DISMISSED: 반영하지 않기로 했다 */
export type FeedbackStatus = "OPEN" | "DONE" | "DISMISSED";

/**
 * 의견 보내기. 대상은 셋 가운데 하나로 가리킨다: questionVersionId(문제), coreQuestionId(핵심 질문),
 * lessonKey와 section(레슨 본문의 구역). surface가 APP이면 대상이 없다. 고칠 곳의 키와 그때의 글은 서버가 찾아 남긴다
 */
export interface FeedbackRequest {
  surface: FeedbackSurface;
  category?: FeedbackCategory;
  message: string;
  questionVersionId?: number;
  coreQuestionId?: number;
  /** 레슨의 slug (예: n-plus-1) */
  lessonKey?: string;
  /** 레슨 페이지의 구역 id (예: q2) */
  section?: string;
  /** 그때의 상황: 내 답, 판정 같은 것. {이름: 글} */
  context?: Record<string, string>;
}

/** 운영 화면에 보이는 의견 한 건. 누가 썼는지는 오지 않는다 */
export interface FeedbackRow {
  id: number;
  createdAt: string;
  surface: FeedbackSurface;
  category: FeedbackCategory;
  /** 주제/레슨 (예: dev/n-plus-1). 앱에 아직 없는 레슨은 레슨 키만. 레슨과 상관없는 의견(APP)은 null */
  lessonKey: string | null;
  lessonTitle: string | null;
  section: string | null;
  /** 주제/레슨/문제. 문제 파일의 questions[].key */
  questionKey: string | null;
  /** 주제/레슨/질문. 문제 파일의 coreQuestions[].key */
  coreQuestionKey: string | null;
  /** 그때의 문제나 질문의 글. 레슨 본문은 레슨 제목. 레슨과 상관없는 의견(APP)은 null */
  targetText: string | null;
  message: string;
  context: Record<string, string>;
  status: FeedbackStatus;
  resolvedAt: string | null;
  /** 보낸 사람에게 보여 주는 한 줄 답. 처리한 의견에만 있다 */
  reply: string | null;
  /** 처리하며 바꾼 문장. 에이전트가 처리 결과와 함께 보낸다. 처리한 의견에만 있다. 내가 보낸 의견(MyFeedback)에는 없다 */
  changes?: FeedbackChange[] | null;
}

/** 의견을 처리하며 바꾼 문장 하나. where는 어디인지 적는 짧은 이름 (예: "빈칸 1") */
export interface FeedbackChange {
  where: string | null;
  before: string;
  after: string;
}

/** 운영 화면의 목록에서 고르는 상태. CLOSED는 처리한 것(반영함과 반영하지 않음) */
export type FeedbackFilter = "OPEN" | "CLOSED" | "ALL";

export interface FeedbackQuery {
  status: FeedbackFilter;
  /** null이면 모든 갈래 */
  category: FeedbackCategory | null;
  /** 1부터 */
  page: number;
  /** 한 페이지의 수. 없으면 30, 300까지 */
  size?: number;
}

/** 운영 화면의 한 페이지. total은 거른 조건의 전체 수, open과 closed는 같은 갈래 안의 수 (탭에 적는다) */
export interface FeedbackPage {
  rows: FeedbackRow[];
  total: number;
  open: number;
  closed: number;
  page: number;
  pageSize: number;
}

/** 내가 보낸 의견 한 건 */
export type MyFeedback = Pick<
  FeedbackRow,
  "id" | "createdAt" | "surface" | "category" | "lessonKey" | "lessonTitle" | "section" | "targetText" | "message" | "status" | "resolvedAt" | "reply"
>;

/**
 * 내 요금제. plan: 유효한 이용권 종류, 없으면 FREE. until: 이용권이 끝나는 때.
 * enforced: 무료 제한을 적용하는지 (결제를 붙이기 전에는 false라 모두 열려 있다).
 * full: 모든 레슨을 복습할 수 있는지. freeLessonsPerUnit: full이 아닐 때 과정마다 복습하는 앞쪽 레슨 수.
 * dailyGrading: 하루 채점 한도
 */
export interface MyPlan {
  plan: "FREE" | "MONTHLY" | "YEARLY" | "PASS_3M" | "GRANT";
  until: string | null;
  enforced: boolean;
  full: boolean;
  freeLessonsPerUnit: number;
  dailyGrading: number;
}

export interface PlayConfig {
  enabled: boolean;
  packageName: string;
  products: { monthly: string; yearly: string; pass3m: string };
}

/** 복습 알림 (reminder/ReminderController.java). enabled가 false면 서버에 키가 없어 알림을 보내지 못한다 */
export interface PushConfig {
  enabled: boolean;
  publicKey: string;
}

/** enabled: 알림을 받는지. hour, minute: 받을 시각(한국 시간, 6시부터 23시 30분까지 30분 단위) */
export interface ReminderSetting {
  enabled: boolean;
  hour: number;
  minute: number;
}

/** 브라우저의 PushSubscription에서 꺼낸 값. p256dh와 auth는 base64url */
export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface TryRequest {
  questionVersionId: number;
  selected: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

import {
  ApiError,
  type AdminLesson,
  type AskMoment,
  type AdminMetrics,
  type ConceptStatus,
  type Home,
  type LessonDetail,
  type Me,
  type MyPlan,
  type PlayConfig,
  type PushConfig,
  type ReminderSetting,
  type LessonSummary,
  type QuestionCard,
  type QuestionView,
  type Report,
  type RetrievoApi,
  type SubmissionResult,
  type SubmitRequest,
  type TryRequest,
  type AnswerKey,
  type ExplanationRequest,
  type ExplanationResult,
  type FeedbackRequest,
  type FeedbackPage,
  type FeedbackQuery,
  type FeedbackStatus,
  type MyFeedback,
  type Pace,
  type ReviewApplication,
  type TodayReviews,
} from "./types";

/*
 * 실제 백엔드 클라이언트. /api 요청은 next.config의 rewrites가 Spring으로 보낸다 (같은 도메인, ADR-010).
 * 로그인: 카카오로 로그인하면 세션 쿠키(SESSION)가 생기고, 브라우저가 알아서 보낸다.
 * 로컬 개발에서는 NEXT_PUBLIC_DEV_USER_ID를 주면 X-Dev-User-Id 헤더로 로그인 없이 쓴다 (백엔드 dev-header=true일 때만).
 * 세션 쿠키를 쓰므로 GET이 아닌 요청에는 CSRF 토큰(XSRF-TOKEN 쿠키 값)을 X-XSRF-TOKEN 헤더로 붙인다.
 */
const devUserId = process.env.NEXT_PUBLIC_DEV_USER_ID;

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/** 30분 단위를 모르는 서버(배포가 엇갈린 잠깐)는 minute을 주지 않는다. 그때는 정각이다 */
function withMinute(setting: ReminderSetting): ReminderSetting {
  return { ...setting, minute: setting.minute ?? 0 };
}

async function request<T>(path: string, init?: RequestInit, { loginOn401 = true } = {}): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");
  if (devUserId) headers.set("X-Dev-User-Id", devUserId);
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET") {
    const token = csrfToken();
    if (token) headers.set("X-XSRF-TOKEN", token);
  }

  const response = await fetch(path, { ...init, headers, credentials: "same-origin" });
  if (response.status === 401 && loginOn401 && window.location.pathname !== "/login") {
    // 로그인이 필요하다. 로그인 화면으로 보낸다 (React 밖이라 라우터 대신 주소를 바꾼다)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 클라이언트 상태를 버리려고 전체를 새로 불러온다
    window.location.href = "/login";
  }
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const problem = (await response.json()) as { detail?: string };
      if (problem.detail) detail = problem.detail;
    } catch {
      // 본문이 JSON이 아니면 상태 문구만 쓴다
    }
    throw new ApiError(response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const httpApi: RetrievoApi = {
  reviewApplications: () => request<ReviewApplication[]>("/api/me/reviews/applications"),
  todayReviews: (extra = 0) => request<TodayReviews>(`/api/me/reviews/today${extra > 0 ? `?extra=${extra}` : ""}`),
  explain: (body: ExplanationRequest) =>
    request<ExplanationResult>("/api/me/reviews/explanations", { method: "POST", body: JSON.stringify(body) }),
  answerKey: (coreQuestionId: number) => request<AnswerKey>(`/api/me/core-questions/${coreQuestionId}/answer-key`),
  cards: () => request<QuestionCard[]>("/api/me/cards"),
  markCard: (coreQuestionId, on) => request<void>(`/api/me/cards/${coreQuestionId}/mark`, { method: on ? "PUT" : "DELETE" }),
  lessons: () => request<LessonSummary[]>("/api/lessons"),
  lesson: (lessonId: number) => request<LessonDetail>(`/api/lessons/${lessonId}`),
  lessonQuestions: (lessonId: number) => request<QuestionView[]>(`/api/lessons/${lessonId}/questions`),
  concepts: () => request<ConceptStatus[]>("/api/me/concepts"),
  practiceQuestion: (conceptId: number) => request<QuestionView>(`/api/me/concepts/${conceptId}/practice-question`),
  report: () => request<Report>("/api/me/report"),
  // 화면을 떠나면서도 보낸다(keepalive). 로그인하지 않은 사람은 401을 받고 그만둔다. 로그인 화면으로 보내지 않는다
  addStudyTime: (seconds: number) =>
    request<void>(
      "/api/me/study-time",
      { method: "POST", body: JSON.stringify({ seconds }), keepalive: true },
      { loginOn401: false },
    ),
  home: () => request<Home>("/api/me/home"),
  choosePace: (lessons: number) =>
    request<Pace>("/api/me/pace", { method: "PUT", body: JSON.stringify({ lessons }) }),
  me: () => request<Me>("/api/me"),
  session: async () => {
    try {
      return await request<Me>("/api/me", undefined, { loginOn401: false });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
  plan: () => request<MyPlan>("/api/me/plan"),
  playConfig: () => request<PlayConfig>("/api/play/config"),
  claimPlayPurchase: (body) =>
    request<MyPlan>("/api/me/purchases/play", { method: "POST", body: JSON.stringify(body) }),
  pushConfig: () => request<PushConfig>("/api/push/config"),
  reminder: () => request<ReminderSetting>("/api/me/reminder").then(withMinute),
  saveReminder: (body) =>
    request<ReminderSetting>("/api/me/reminder", { method: "PUT", body: JSON.stringify(body) }).then(withMinute),
  testReminder: () => request<{ sent: number }>("/api/me/reminder/test", { method: "POST" }),
  addPushSubscription: (body) =>
    request<void>("/api/me/push-subscriptions", { method: "POST", body: JSON.stringify(body) }),
  removePushSubscription: (endpoint) =>
    request<void>("/api/me/push-subscriptions/remove", { method: "POST", body: JSON.stringify({ endpoint }) }),
  logout: () => request<void>("/api/logout", { method: "POST" }),
  deleteAccount: () => request<void>("/api/me", { method: "DELETE" }),
  submit: (body: SubmitRequest) =>
    request<SubmissionResult>("/api/submissions", { method: "POST", body: JSON.stringify(body) }),
  tryAnswer: (body: TryRequest) =>
    request<SubmissionResult>("/api/try/answers", { method: "POST", body: JSON.stringify(body) }),
  // 관리자가 아니면 404다. 로그인 화면으로 보내지 않는다 (화면이 있다는 것을 드러내지 않는다)
  adminMetrics: () => request<AdminMetrics>("/api/admin/metrics", undefined, { loginOn401: false }),
  sendFeedback: async (body: FeedbackRequest) => {
    await request<{ id: number }>("/api/me/feedback", { method: "POST", body: JSON.stringify(body) });
  },
  feedbackAsk: async () => (await request<{ moment: AskMoment | null }>("/api/me/feedback/ask")).moment,
  feedbackAsked: (moment: AskMoment) => request<void>(`/api/me/feedback/ask/${moment}`, { method: "PUT" }),
  myFeedback: () => request<MyFeedback[]>("/api/me/feedback"),
  adminFeedback: (query: FeedbackQuery) => {
    const params = new URLSearchParams({ status: query.status, page: String(query.page) });
    if (query.category) params.set("category", query.category);
    if (query.size) params.set("size", String(query.size));
    return request<FeedbackPage>(`/api/admin/feedback?${params}`, undefined, { loginOn401: false });
  },
  markFeedback: (id: number, status: FeedbackStatus, reply: string | null) =>
    request<void>(
      `/api/admin/feedback/${id}/status`,
      { method: "PUT", body: JSON.stringify({ status, reply }) },
      { loginOn401: false },
    ),
  adminContent: () => request<AdminLesson[]>("/api/admin/content", undefined, { loginOn401: false }),
  adminAnswer: (body: TryRequest) =>
    request<SubmissionResult>(
      "/api/admin/content/answers",
      { method: "POST", body: JSON.stringify(body) },
      { loginOn401: false },
    ),
  adminExplain: (body: ExplanationRequest) =>
    request<ExplanationResult>(
      "/api/admin/content/explanations",
      { method: "POST", body: JSON.stringify(body) },
      { loginOn401: false },
    ),
};

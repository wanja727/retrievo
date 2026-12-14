import type { PostHog } from "posthog-js";

/*
 * 방문 통계 (PostHog). 가입하지 않고 떠나는 사람이 어디서 나가는지 보려고 쓴다 (docs/roadmap.md "운영").
 *
 * 지키는 것. 바꾸면 개인정보처리방침(/legal/privacy)도 함께 고친다
 * - 쿠키를 쓰지 않는다. 방문을 잇는 임의의 값은 탭을 닫으면 지워지는 sessionStorage에만 둔다
 * - 회원을 알아볼 값(회원번호, 닉네임)과 학습자가 쓴 답을 보내지 않는다. identify를 부르지 않는다
 * - 화면 녹화, 자동 수집(누른 곳과 입력), 설문, 기능 플래그는 끈다. 화면 이동과 아래 track으로 보낸 것만 간다
 * - 관리자 화면(/admin)에서는 보내지 않는다. 관리자 화면을 한 번 연 브라우저는 그 뒤로 어느 화면에서도 보내지 않는다:
 *   운영자의 방문이 깔때기에 섞이지 않게 한다. IP도 회원번호도 보내지 않아서 PostHog에서는 운영자를 가려낼 수 없다
 * - 키(NEXT_PUBLIC_POSTHOG_KEY)가 있는 운영 배포에서만 보낸다. 없으면 라이브러리도 받지 않는다
 */

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "";
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

/** 깔때기를 이루는 이벤트. 이름을 바꾸면 PostHog에 만든 깔때기도 고쳐야 한다 */
export type AnalyticsEvent =
  /** 레슨 본문을 depth(25, 50, 75, 100)%까지 읽었다. 레슨을 한 번 여는 동안 깊이마다 한 번만 보낸다 */
  | "lesson_read"
  /** 로그인하지 않은 사람이 레슨 끝의 "문제로 확인하기"를 눌렀다 */
  | "try_started"
  /** 로그인하지 않은 사람이 그 문제를 끝까지 풀었다 */
  | "try_completed"
  /** 로그인 버튼을 눌렀다. provider: kakao, google, naver */
  | "login_clicked"
  /** 로그인한 채로 이 탭에서 처음 화면을 열었다. joined_today가 true면 오늘 가입한 사람이다 */
  | "member_session_started"
  /** 로그인한 사람이 레슨 문제를 풀기 시작했다 */
  | "lesson_quiz_started"
  /** 로그인한 사람이 레슨 문제를 모두 맞혀 끝냈다 */
  | "lesson_completed"
  /** 로그인하지 않은 사람에게 가입을 권하는 띠를 보였다. place: first_lesson(첫 레슨을 절반 읽으면 뜨는 띠), second_lesson(두 번째 레슨부터 뜨는 띠) */
  | "nudge_shown"
  /**
   * 그 띠나 풀이 완료 화면에서 로그인으로 가는 버튼을 눌렀다. place: first_lesson, second_lesson, try_done.
   * 로그인하지 않고 연 화면의 로그인 버튼도 같다. place: guest_today, guest_report, guest_lessons, guest_me
   * 서비스 소개 화면(첫 화면)의 시작하기 버튼도 같다. place: landing_top, landing_hero, landing_bottom
   */
  | "nudge_clicked"
  /** 로그인하지 않고 푼 답을 로그인한 뒤 기록으로 이었다. answers는 이은 답 수 */
  | "try_carried";

type Props = Record<string, string | number | boolean>;

/** 읽기 깊이를 재는 눈금(%) */
export const READ_DEPTHS = [25, 50, 75, 100] as const;

/**
 * 스크롤 위치에서 새로 넘은 눈금을 고른다. sent는 이미 보낸 눈금이다.
 * 끝(100)은 맨 아래 조금 앞에서도 닿은 것으로 본다: 화면 높이의 차이로 마지막 몇 픽셀을 못 내리는 일이 있다
 */
export function newReadDepths(scrollY: number, maxScroll: number, sent: ReadonlySet<number>): number[] {
  if (maxScroll <= 0) return [];
  const percent = (scrollY / maxScroll) * 100;
  return READ_DEPTHS.filter((depth) => percent >= (depth === 100 ? 97 : depth) && !sent.has(depth));
}

/** 지금 이 브라우저에서 수집을 하는가. 키가 없으면(로컬, 미리보기) 아무것도 하지 않는다 */
export function analyticsEnabled(key = KEY): boolean {
  return key !== "";
}

/** 관리자 화면에서 생긴 것은 보내지 않는다 */
export function isPrivatePath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

const EXCLUDED = "retrievo.analytics.off";

/** 이 브라우저를 통계에서 뺐는가. 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서는 빼지 않은 것으로 본다 */
export function browserExcluded(): boolean {
  try {
    return window.localStorage.getItem(EXCLUDED) !== null;
  } catch {
    return false;
  }
}

/** 이 브라우저를 통계에서 뺀다. 관리자 화면이 열릴 때 부른다. 이미 켜진 뒤에도 그때부터 보내지 않는다 */
export function excludeThisBrowser(): void {
  try {
    window.localStorage.setItem(EXCLUDED, "1");
  } catch {
    // 저장하지 못하면 이번 화면에서만 /admin 규칙으로 막힌다
  }
}

let client: Promise<PostHog | null> | null = null;

/** 라이브러리를 처음 쓸 때 받아 온다. 첫 화면을 그리는 데 끼어들지 않게 한다 */
function load(): Promise<PostHog | null> {
  if (typeof window === "undefined" || !analyticsEnabled() || browserExcluded()) return Promise.resolve(null);
  client ??= import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(KEY, {
        api_host: HOST,
        persistence: "sessionStorage",
        person_profiles: "identified_only",
        autocapture: false,
        capture_pageview: "history_change",
        capture_pageleave: true,
        disable_session_recording: true,
        disable_surveys: true,
        advanced_disable_flags: true,
        // 아래는 PostHog 프로젝트 설정으로도 켤 수 있는 것들이다. 설정이 바뀌어도 보내지 않게 여기서도 끈다
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        capture_dead_clicks: false,
        before_send: (event) => (isPrivatePath(window.location.pathname) || browserExcluded() ? null : event),
      });
      return posthog;
    })
    .catch(() => null);
  return client;
}

/** 화면이 뜬 뒤에 부른다. 화면 이동(페이지 보기)을 세기 시작한다 */
export function startAnalytics(): void {
  void load();
}

/**
 * 이벤트 하나를 보낸다. props에는 레슨 슬러그나 개수처럼 사람을 알아볼 수 없는 값만 넣는다.
 * leaving: 바로 다른 사이트로 떠나는 누름(로그인 버튼)이면 true. 떠나는 중에도 보내지게 한다
 */
export function track(event: AnalyticsEvent, props?: Props, leaving = false): void {
  void load().then((posthog) => {
    posthog?.capture(event, props, leaving ? { send_instantly: true, transport: "sendBeacon" } : undefined);
  });
}

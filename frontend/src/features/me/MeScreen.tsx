"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { ArrowRightIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { LoginLink } from "@/components/ui/LoginGate";
import { api, apiMode } from "@/lib/api";
import { memberHint } from "@/lib/memberHint";
import { feedbackSeen, myFeedbackNote } from "@/lib/myFeedback";
import { planSummary } from "@/lib/plan";
import { currentSession } from "@/lib/session";
import { useRemote } from "@/lib/useRemote";
import { forgetDevice } from "@/lib/push";
import { ReminderCard } from "../reminder/ReminderCard";
import { PRINCIPLES } from "./MethodScreen";
import { FirstRunSheet } from "../today/FirstRunSheet";

/** 로그인하지 않았으면 null. 그때는 프로필 자리에 로그인 안내를 두고, 안내와 앱 정보는 그대로 보여 준다 */
const fetchMe = async () => {
  const me = await currentSession();
  if (!me) return null;
  const [plan, feedbackNote] = await Promise.all([
    api.plan(),
    // 한 줄의 설명일 뿐이라, 받지 못해도 화면은 그대로 연다
    api.myFeedback().then(
      (rows) => myFeedbackNote(rows, feedbackSeen.read()),
      () => myFeedbackNote([], 0),
    ),
  ]);
  return { ...me, plan, feedbackNote };
};

const LESSON_SITE = "https://wanja727.github.io/dev-lessons/";
const SOURCE = "https://github.com/wanja727/retrievo";

/**
 * 나: 프로필과, 이 앱이 왜 이렇게 묻는지 다시 볼 수 있는 곳.
 * 로그아웃은 실제 백엔드를 쓸 때만 보인다.
 */
export function MeScreen() {
  const [state, retry] = useRemote(fetchMe);
  const [helpOpen, setHelpOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  /** 계정 삭제는 한 번 더 확인한다: idle → confirm → deleting. 실패하면 confirm으로 돌아가 오류를 보인다 */
  const [deletion, setDeletion] = useState<"idle" | "confirm" | "deleting">("idle");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteAccount = async () => {
    setDeletion("deleting");
    setDeleteError(null);
    try {
      // 서버의 구독은 계정과 함께 지워진다. 브라우저에 남은 구독도 끊는다
      await forgetDevice().catch(() => {});
      await api.deleteAccount();
      memberHint.clear();
      // 계정이 없어졌으니 화면에 남은 내 데이터를 버리고 로그인 화면으로
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 클라이언트 상태를 버리려고 전체를 새로 불러온다
      window.location.href = "/login?deleted";
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "지우지 못했어요");
      setDeletion("confirm");
    }
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      // 이 기기의 알림 구독을 지운다. 남겨 두면 로그아웃한 뒤에도, 다른 사람이 로그인한 뒤에도 내 알림이 온다
      await forgetDevice().catch(() => {});
      await api.logout();
    } finally {
      memberHint.clear();
      // 세션이 끝났으니 로그인 화면으로. 화면에 남은 내 데이터를 버리려고 새로 불러온다. 서버 응답이 실패해도 보낸다
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 클라이언트 상태를 버리려고 전체를 새로 불러온다
      window.location.href = "/login";
    }
  };

  if (state.status === "error") {
    return <LoadError what="내 정보를" message={state.message} onRetry={retry} />;
  }

  const me = state.status === "ready" ? state.data : null;
  const guest = state.status === "ready" && !me;

  return (
    <main className="app-frame app-wide">
      <BottomNav active="나" />
      <header className="flex h-14 shrink-0 items-center px-6">
        <h1 className="text-[17px] font-semibold tracking-[-0.3px] lg:text-[22px]">나</h1>
      </header>

      {/* 넓은 화면에서는 두 단으로 나눈다: 왼쪽은 내 것(프로필, 요금제, 알림), 오른쪽은 안내와 계정. 좁은 화면에서는 감싼 틀이 없는 것과 같다 */}
      <div className="contents lg:grid lg:grid-cols-2 lg:items-start">
        <div className="contents lg:block">

          <section className="hero mx-4 mt-1 flex items-center gap-4 px-5 py-5" aria-label="프로필">
            {me ? (
              <>
                <span
                  className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-[22px] font-semibold text-white"
                  aria-hidden="true"
                >
                  {me.nickname.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[22px] leading-tight font-semibold tracking-[-0.6px]">{me.nickname}</div>
                  <p className="mt-1 text-[13px] text-muted">
                    <b className="font-semibold text-accent-ink">{me.days}일째</b> 꺼내는 중
                  </p>
                  <p className="text-[13px] text-soft">{formatDate(me.joinedOn)}부터</p>
                </div>
              </>
            ) : guest ? (
              <div className="min-w-0 flex-1">
                <div className="text-[17px] font-semibold tracking-[-0.3px]">로그인하지 않았어요</div>
                <p className="mt-1 text-[13px] leading-relaxed text-balance text-muted">
                  로그인하면 배운 내용을 잊을&nbsp;때쯤, 알아서 다시 물어봐 드려요.
                </p>
                <LoginLink place="guest_me" className="mt-4" />
              </div>
            ) : (
              <div aria-busy="true" aria-label="불러오는 중">
                <div className="h-7 w-28 rounded bg-white/70" />
                <div className="mt-2 h-4 w-44 rounded bg-white/70" />
              </div>
            )}
          </section>

          {/* 유료 제한을 켜기 전에는 모두 무료라 요금제라는 항목을 두지 않는다 (2026-12-15, docs/roadmap.md "요금제") */}
          {me?.plan.enforced && (
            <section className="mx-4 mt-6" aria-labelledby="plan-title">
              <h2 id="plan-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
                요금제
              </h2>
              <Link href="/me/plans" className="card flex min-h-16 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-medium tracking-[-0.2px]">{planSummary(me.plan).name}</div>
                  <div className="mt-0.5 text-[13px] text-soft">{planSummary(me.plan).note}</div>
                </div>
                <ArrowRightIcon size={16} className="shrink-0 text-faint" />
              </Link>
            </section>
          )}

          {me && <ReminderCard />}

        </div>
        <div className="contents lg:block lg:[&>section:first-child]:mt-1">
          <section className="mx-4 mt-6" aria-labelledby="method-title">
            <h2 id="method-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
              Retrievo가 묻는 방식
            </h2>
            <div className="card overflow-hidden">
              <Row href="/me/method" title="기억을 관리하는 방법" note={`언제 다시 묻는지와 그 근거 ${PRINCIPLES.length}가지`} />
              <Row onClick={() => setHelpOpen(true)} title="숫자의 뜻" note="처음에 본 안내를 다시 봐요" />
            </div>
          </section>

          {me && (
            <section className="mx-4 mt-6" aria-labelledby="feedback-title">
              <h2 id="feedback-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
                의견
              </h2>
              <div className="card overflow-hidden">
                <Row href="/me/feedback/new" title="의견 보내기" note="서비스 의견, 레슨 추가 요청, 면접에서 받은 질문" />
                <Row href="/me/feedback" title="내가 보낸 의견" note={me.feedbackNote} />
              </div>
            </section>
          )}

          <section className="mx-4 mt-6" aria-labelledby="about-title">
            <h2 id="about-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
              앱 정보
            </h2>
            <div className="card overflow-hidden">
              <Row href={LESSON_SITE} external title="레슨 사이트" note="레슨 본문과 검증 테스트를 공개한 곳" />
              <Row href={SOURCE} external title="소스 코드" note="GitHub의 wanja727/retrievo" />
              <Row href="/legal/terms" title="이용약관" note="서비스를 쓰는 조건" />
              <Row href="/legal/privacy" title="개인정보처리방침" note="무엇을 받고 어디에 맡기며 언제 지우는지" />
              <div className="flex h-14 items-center justify-between px-4 text-[15px] font-medium">
                <span>버전</span>
                <span className="text-[13px] font-normal text-soft">{process.env.NEXT_PUBLIC_APP_VERSION || "개발 중"}</span>
              </div>
            </div>
          </section>

          {apiMode === "http" && !guest && (
            <section className="mx-4 mt-6" aria-label="계정">
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className="card flex h-14 w-full items-center px-4 text-left text-[15px] text-muted disabled:text-faint"
              >
                {loggingOut ? "로그아웃하는 중" : "로그아웃"}
              </button>
            </section>
          )}

          {!guest && (
          <section id="delete" className="mx-4 mt-3" aria-label="계정 삭제">
            {deletion === "idle" ? (
              <button
                type="button"
                onClick={() => setDeletion("confirm")}
                className="flex h-11 w-full items-center px-4 text-left text-[13px] text-soft underline-offset-2 hover:underline"
              >
                계정 삭제
              </button>
            ) : (
              <div className="card px-4 py-4" role="group" aria-labelledby="delete-title">
                <h2 id="delete-title" className="text-[15px] font-semibold">
                  계정을 지울까요?
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  푼 문제, 복습 일정, 설명한 답과 채점 결과까지 모두 지워요. 되돌릴 수 없어요. 같은 계정으로 다시
                  로그인하면 처음부터 시작해요.
                </p>
                {deleteError && (
                  <p role="alert" className="mt-2 text-[13px] text-wrong">
                    {deleteError}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDeletion("idle");
                      setDeleteError(null);
                    }}
                    disabled={deletion === "deleting"}
                    className="tile h-11 flex-1 rounded-full text-[15px] font-medium text-sub"
                  >
                    그만두기
                  </button>
                  <button
                    type="button"
                    onClick={deleteAccount}
                    disabled={deletion === "deleting"}
                    className="h-11 flex-1 rounded-full border border-line-strong text-[15px] font-semibold text-ink disabled:text-faint"
                  >
                    {deletion === "deleting" ? "지우는 중" : "모두 지우기"}
                  </button>
                </div>
              </div>
            )}
          </section>
          )}

        </div>
      </div>

      <div className="mt-auto pt-8" />

      {helpOpen && <FirstRunSheet title="숫자의 뜻" onClose={() => setHelpOpen(false)} />}
    </main>
  );
}

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

function Row({
  title,
  note,
  href,
  external,
  onClick,
}: {
  title: string;
  note: string;
  href?: string;
  external?: boolean;
  onClick?: () => void;
}) {
  const body: ReactNode = (
    <>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium tracking-[-0.2px]">{title}</div>
        <div className="mt-0.5 text-[13px] text-soft">{note}</div>
      </div>
      <ArrowRightIcon size={16} className={`shrink-0 text-faint ${external ? "-rotate-45" : ""}`} />
    </>
  );
  const cls = "flex h-16 w-full items-center gap-3 border-b border-line px-4 text-left last:border-b-0";
  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {body}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

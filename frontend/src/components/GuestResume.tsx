"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api";
import { doneParam, guestResume } from "@/lib/guestResume";

/**
 * 로그인하지 않고 레슨을 읽다가 로그인한 사람을 그 레슨으로 돌려보낸다. 아무것도 그리지 않는다.
 * 문제를 끝까지 풀고 왔으면 그때 낸 답을 순서대로 제출해 기록을 잇는다 (lib/guestResume.ts).
 * 그러면 맞힌 질문의 복습 일정이 잡히고, 레슨의 완료 화면에서 이어 간다.
 *
 * 카카오 로그인은 늘 첫 화면(/)으로 돌아오므로 거기서만 본다.
 */
export function GuestResume() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    // 첫 화면을 가려 둔 것(layout.tsx의 COVER_RESUME)을 걷는다. 레슨으로 넘어온 뒤나, 넘어갈 일이 없을 때 부른다
    const uncover = () => {
      delete document.documentElement.dataset.resuming;
    };
    if (pathname !== "/") return uncover();
    const pending = guestResume.peek();
    if (!pending) return uncover();
    let alive = true;
    (async () => {
      const me = await api.session().catch(() => null);
      // 아직 로그인하지 않았으면 그대로 둔다. 로그인하고 돌아왔을 때 쓴다
      if (!me) uncover();
      if (!me || !alive) return;
      guestResume.clear();
      const done = pending.done;
      if (done) {
        // 낸 순서대로 보낸다: 서버가 첫 시도와 다시 맞힌 것을 그 순서로 가린다. 하나가 실패해도 나머지는 잇는다
        for (const a of pending.attempts) {
          await api
            .submit({ clientSubmissionId: a.id, questionVersionId: a.questionVersionId, selected: a.selected, mode: "LESSON" })
            .catch(() => {});
        }
        track("try_carried", { lesson: pending.slug, answers: pending.attempts.length });
      }
      if (!alive) return;
      router.replace(`/lessons/${pending.slug}${done ? `?done=${doneParam(done)}` : ""}`);
    })();
    return () => {
      alive = false;
    };
  }, [pathname, router]);

  return null;
}

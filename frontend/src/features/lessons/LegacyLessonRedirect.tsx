"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { api } from "@/lib/api";
import { appLessonHref, asLessonSection } from "@/lib/lessonProgress";

/**
 * 예전 레슨 주소(/lessons/12, 숫자 id)로 왔을 때. 레슨 목록에서 그 id의 slug를 찾아 새 주소로 옮긴다.
 * 홈 화면에 추가한 앱이나 브라우저 기록에 예전 주소가 남아 있다. 없는 id면 레슨 목록으로 간다
 */
export function LegacyLessonRedirect({ lessonId }: { lessonId: number }) {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    api
      .lessons()
      .then((lessons) => {
        if (!alive) return;
        const lesson = lessons.find((l) => l.id === lessonId);
        const at = asLessonSection(new URLSearchParams(window.location.search).get("at"));
        router.replace(lesson ? appLessonHref(lesson.key, at) : "/lessons");
      })
      .catch(() => alive && router.replace("/lessons"));
    return () => {
      alive = false;
    };
  }, [lessonId, router]);
  return <SessionSkeleton />;
}

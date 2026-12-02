"use client";

import { SessionSkeleton } from "@/components/ui/SessionSkeleton";
import { LoadError } from "@/components/ui/LoadError";
import { api } from "@/lib/api";
import { pickTryLesson } from "@/lib/tryLesson";
import { useRemote } from "@/lib/useRemote";
import { LessonSession } from "./LessonSession";

const fetchTryLesson = async () => pickTryLesson(await api.lessons());

/**
 * 로그인 없이 둘러보기. 레슨 하나를 읽고 문제를 푼다. 채점만 하고 기록은 남기지 않는다.
 * 처음 온 사람과 스토어 심사자가 카카오 로그인 전에 앱이 하는 일을 볼 수 있게 한다
 */
export function TrySession() {
  const [load, retry] = useRemote(fetchTryLesson);
  if (load.status === "loading") return <SessionSkeleton />;
  if (load.status === "error") return <LoadError what="레슨을" message={load.message} onRetry={retry} />;
  if (!load.data) return <LoadError what="둘러볼 레슨을" message="아직 풀 수 있는 레슨이 없어요" onRetry={retry} />;
  return <LessonSession lessonId={load.data.id} guest />;
}

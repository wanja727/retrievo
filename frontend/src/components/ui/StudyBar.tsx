import { LESSON_SIZE, type StudyDay } from "@/lib/activity";

/**
 * 하루의 학습량 막대. 레슨(진한 색)을 아래에 두고 복습을 그 위에 쌓는다.
 * 레슨 하나는 복습 질문 하나보다 조금 두껍고, 레슨마다 크기가 같다 (lib/activity.ts).
 * 부모가 높이를 정한다. max는 같은 그래프에서 가장 큰 날의 크기다
 */
export function StudyBar({ day, max, delay }: { day: StudyDay; max: number; delay: number }) {
  const total = day.size;
  if (total === 0) {
    return (
      <span className="flex h-full w-full items-end">
        <span className={`h-1 w-full rounded-md ${day.future ? "" : "bg-line"}`} />
      </span>
    );
  }
  return (
    <span className="flex h-full w-full items-end">
      <span
        className="grow-y flex w-full flex-col gap-px overflow-hidden rounded-md"
        style={{ height: `${Math.max((total / max) * 100, 10)}%`, animationDelay: `${delay}ms` }}
      >
        {day.reviews > 0 && <span className="min-h-[3px] bg-memory-2" style={{ flexGrow: day.reviews, flexBasis: 0 }} />}
        {day.lessons > 0 && <span className="min-h-[3px] bg-accent-ink" style={{ flexGrow: day.lessons * LESSON_SIZE, flexBasis: 0 }} />}
      </span>
    </span>
  );
}

/** 막대의 말: "레슨 1개, 복습 12개". 하나도 없으면 빈 글 */
export function studyBarLabel(day: StudyDay): string {
  return [day.lessons > 0 ? `레슨 ${day.lessons}개` : "", day.reviews > 0 ? `복습 ${day.reviews}개` : ""].filter(Boolean).join(", ");
}

/**
 * 날의 표시 (오늘 화면의 연속 학습 줄과 기록 화면의 달력). 답을 낸 날에는 모두 체크가 있다:
 * 조금 한 날은 옅은 면에 라벤더 체크, 다 한 날은 광택이 있는 면에 흰 체크(globals.css의 .day-gem). 오늘은 테두리다.
 * 옅은 면만 두면 칠하다 만 것처럼 보였고, 진하기만 다르면 다 한 날이 더 값지게 읽히지 않았다 (2026-12-12 사용자 의견).
 * 큰 표시(오늘 화면)는 처음 보일 때 빛이 한 번 지나간다
 */
export function DayDot({ day, size }: { day: StudyDay; size: "md" | "sm" }) {
  const box = size === "md" ? "size-8" : "size-7";
  const fill =
    day.mark === "done"
      ? size === "md"
        ? "day-gem day-gem-sheen"
        : "day-gem day-gem-sm"
      : day.mark === "some"
        ? "bg-memory-1 text-accent-ink"
        : day.future || day.isToday
          ? ""
          : "bg-surface";
  const ring = day.isToday && day.mark !== "done" ? "border-[1.5px] border-accent" : "";
  return (
    <span className={`flex ${box} items-center justify-center rounded-full ${fill} ${ring}`}>
      {day.mark !== "none" && (
        <svg
          width={size === "md" ? 16 : 14}
          height={size === "md" ? 16 : 14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
    </span>
  );
}

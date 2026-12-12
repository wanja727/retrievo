"use client";

import { useState } from "react";
import { PrimaryButton, TextButton } from "@/components/ui/buttons";
import { CheckIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/Sheet";
import { api, type Pace } from "@/lib/api";

/** 이름을 붙여 미리 골라 둔 학습량. 그보다 많이 배우려는 사람은 자유 설정에서 고른다 */
const PRESETS = [
  { lessons: 1, name: "꾸준히" },
  { lessons: 2, name: "열심히" },
];

/** 자유 설정에서 고르는 가장 작은 레슨 수. 그 아래는 위의 두 칸이 맡는다 */
const FREE_FROM = PRESETS.length + 1;

/**
 * 하루 학습량 고르기 (2026-12-13). 오늘 할 일의 "학습량 바꾸기"로 연다.
 *
 * 고르는 것은 하루에 배울 새 레슨 수 하나다. 복습 수를 따로 고르게 하지 않는다: 복습은 다시 물어볼 때가 된 질문만 묻는 것이라
 * 목표로 정할 수 없고, 레슨을 늘리면 며칠 뒤 복습이 그만큼 돌아온다. 그래서 칸마다 레슨 수와 함께 그때의 복습 한도를 보여 준다.
 * 빨리 익히고 싶은 사람에게 여는 길은 간격을 줄이는 것이 아니라 레슨을 더 배우는 것이다 (복습 간격은 누구에게나 같다).
 *
 * 고른 칸은 라벤더 선과 옅은 라벤더 면, 그리고 체크로 알린다 (색만으로 알리지 않는다).
 * 저장하면 오늘부터 쓰고 오늘 화면을 다시 불러온다. 지난 날의 표시는 그날의 학습량으로 따져서 바뀌지 않는다
 */
export function PaceSheet({ pace, onClose, onSaved }: { pace: Pace; onClose: () => void; onSaved: () => void }) {
  const [lessons, setLessons] = useState(pace.lessons);
  /** 자유 설정 칸에 보이는 수. 위의 두 칸을 고른 동안에도 남아 있다 */
  const [free, setFree] = useState(Math.max(FREE_FROM, pace.lessons));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const freeOn = lessons >= FREE_FROM;
  const limit = (n: number) => n * pace.reviewsPerLesson;

  const step = (by: number) => {
    const next = Math.min(pace.maxLessons, Math.max(FREE_FROM, free + by));
    setFree(next);
    setLessons(next);
  };

  const save = async () => {
    if (lessons === pace.lessons) {
      onClose();
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      await api.choosePace(lessons);
      onSaved();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <Sheet labelledBy="pace-title" onClose={onClose}>
      <h2 id="pace-title" className="text-[22px] font-semibold tracking-[-0.4px]">
        하루에 얼마나 배울까요?
      </h2>
      <p className="mt-2 text-[15px] leading-[1.55] text-sub">
        배운 질문은 며칠 간격으로 다시 물어요. 그래서 레슨을 늘리면 복습도 함께 늘어요. 꾸준히 할 수 있는 만큼 골라요.
      </p>

      <div role="radiogroup" aria-labelledby="pace-title" className="mt-5 grid grid-cols-2 gap-2.5">
        {PRESETS.map((p) => {
          const on = lessons === p.lessons;
          return (
            <button
              key={p.lessons}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setLessons(p.lessons)}
              className={`${option(on)} px-4 py-3.5 text-left`}
            >
              {on && <Chosen />}
              <span className="block text-[13px] font-medium text-soft">{p.name}</span>
              <Amount lessons={p.lessons} />
              <span className="mt-1 block text-[13px] text-muted">복습은 {limit(p.lessons)}개까지</span>
            </button>
          );
        })}

        {pace.maxLessons >= FREE_FROM && (
          <div className={`${option(freeOn)} col-span-2 flex items-center gap-2 py-2 pr-3 pl-1`}>
            {freeOn && <Chosen />}
            <button
              type="button"
              role="radio"
              aria-checked={freeOn}
              onClick={() => setLessons(free)}
              className="min-w-0 flex-1 rounded-2xl px-3 py-1.5 text-left"
            >
              <span className="block text-[13px] font-medium text-soft">자유 설정</span>
              <Amount lessons={free} />
              <span className="mt-1 block text-[13px] text-muted">복습은 {limit(free)}개까지</span>
            </button>
            <Step label="레슨 하나 줄이기" disabled={free <= FREE_FROM} onClick={() => step(-1)}>
              <path d="M6 12h12" />
            </Step>
            <Step label="레슨 하나 늘리기" disabled={free >= pace.maxLessons} onClick={() => step(1)}>
              <path d="M6 12h12" />
              <path d="M12 6v12" />
            </Step>
          </div>
        )}
      </div>

      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        오늘부터 바뀌어요. 지난 날의 기록은 그대로예요.
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-[13px] leading-relaxed font-medium text-ink">
          저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요.
        </p>
      )}

      <PrimaryButton onClick={save} disabled={saving} className="mt-5">
        이렇게 할게요
      </PrimaryButton>
      <TextButton onClick={onClose} className="-mb-3 mt-1">
        취소
      </TextButton>
    </Sheet>
  );
}

/** 고르는 칸의 틀: 고른 칸은 라벤더 선과 옅은 라벤더 면 */
const option = (on: boolean) => `relative rounded-[20px] border ${on ? "border-accent bg-accent-soft" : "tile"}`;

/** 새 레슨 수. 칸에서 가장 크게 읽히는 값이다 */
function Amount({ lessons }: { lessons: number }) {
  return (
    <span className="mt-1 flex items-baseline gap-1.5">
      <span className="text-[15px] font-medium text-sub">새 레슨</span>
      <span className="text-[28px] leading-none font-semibold tracking-[-1px] tabular-nums">{lessons}</span>
      <span className="text-[15px] font-medium text-sub">개</span>
    </span>
  );
}

/** 고른 칸의 모서리에 얹는 체크 */
function Chosen() {
  return (
    <span
      className="pop absolute -top-2 -right-1.5 flex size-6 items-center justify-center rounded-full bg-accent text-white"
      aria-hidden="true"
    >
      <CheckIcon size={13} strokeWidth={3} />
    </span>
  );
}

function Step({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-accent-ink ring-1 ring-line-strong transition-[scale] duration-150 active:scale-[0.94] disabled:text-faint motion-reduce:active:scale-100"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

"use client";

import { useEffect, useMemo, useReducer, useRef, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { MicIcon } from "@/components/ui/icons";
import { EMPTY_DRAFT, insertionTarget, reduceSpoken, wordRanges, type Range, type SpokenDraft } from "@/lib/spokenDraft";
import { useSpeechInput } from "@/lib/useSpeechInput";

/**
 * 말하거나 적는 답 하나. 글과, 말한 글을 고치는 상태(lib/spokenDraft)와, 음성 입력을 함께 든다.
 * 마이크 버튼과 칸이 떨어져 있어서 화면이 들고 있다가 둘에 넘긴다
 */
export function useSpokenDraft() {
  const [draft, dispatch] = useReducer(reduceSpoken, EMPTY_DRAFT);
  const events = useMemo(
    () => ({
      onText: (text: string) => dispatch({ type: "spoken", text }),
      onHear: () => dispatch({ type: "hear" }),
      onQuiet: () => dispatch({ type: "quiet" }),
    }),
    [],
  );
  const speech = useSpeechInput(events.onText, events);
  return { draft, dispatch, speech };
}

type Spoken = ReturnType<typeof useSpokenDraft>;

const same = (a: Range | null, b: Range) => a !== null && a.start === b.start && a.end === b.end;

const pill =
  "relative inline-flex h-9 items-center rounded-full border border-accent-line px-3.5 text-[13px] font-semibold text-accent-ink transition-[background-color] duration-150 before:absolute before:inset-x-0 before:-inset-y-1 active:bg-accent-soft disabled:opacity-60";

/**
 * 적거나 말해서 답하는 칸. 마이크는 엄지가 닿는 화면 아래의 `MicButton`이 켠다.
 *
 * 듣는 동안에는 글 칸 대신 낱말을 하나씩 누를 수 있는 면을 보여 준다 (2026-12-10). 음성 인식이 틀린 곳을 자판 없이 고치려는 것이다.
 * - 틀린 낱말을 누르면 고른 것이 되고, 다시 말하면 그 낱말이 바뀐다. 고른 낱말은 지우거나 자판으로 고칠 수도 있다
 * - 방금 말한 것은 통째로 지울 수 있다
 * 듣기를 멈추면 글 칸으로 돌아와 손으로 고친다. 인식이 안 되면 칸 아래에 이유를 적는다.
 */
export function SpokenInput({
  id,
  spoken,
  placeholder,
  rows = 3,
  disabled,
}: {
  id: string;
  spoken: Spoken;
  placeholder: string;
  rows?: number;
  disabled?: boolean;
}) {
  const { draft, dispatch, speech } = spoken;
  const field = useRef<HTMLTextAreaElement>(null);
  const picked = speech.listening ? draft.selection : null;

  /** 고른 낱말을 자판으로 고친다. 누른 그 자리에서 글 칸을 띄우고 초점을 줘야 폰에서 자판이 올라온다 */
  const fixByHand = () => {
    if (!picked) return;
    flushSync(() => {
      speech.cancel();
      dispatch({ type: "release" });
    });
    field.current?.focus();
    field.current?.setSelectionRange(picked.start, picked.end);
  };

  let help: ReactNode = null;
  if (picked) {
    help = (
      <>
        <p className="text-[13px] leading-relaxed text-soft" role="status">
          다시 말하면 고른 낱말이 바뀌어요.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => dispatch({ type: "delete" })} disabled={disabled} className={pill}>
            지우기
          </button>
          <button type="button" onClick={fixByHand} disabled={disabled} className={pill}>
            직접 고치기
          </button>
        </div>
      </>
    );
  } else if (draft.spoken.length > 0) {
    help = (
      <>
        {speech.listening && (
          <p className="text-[13px] leading-relaxed text-soft">틀린 낱말을 누르고 다시 말하면 고칠 수 있어요.</p>
        )}
        <div className={`flex flex-wrap gap-2 ${speech.listening ? "mt-2" : ""}`}>
          <button type="button" onClick={() => dispatch({ type: "undo" })} disabled={disabled} className={pill}>
            방금 말한 것 지우기
          </button>
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="field rounded-2xl border border-accent-line px-4 py-2 focus-within:border-accent">
        {speech.listening ? (
          <SpokenWords draft={draft} interim={speech.interim} rows={rows} disabled={disabled} onSelect={(range) => dispatch({ type: "select", range })} />
        ) : (
          <textarea
            ref={field}
            id={id}
            value={draft.text}
            onChange={(e) => dispatch({ type: "typed", text: e.target.value })}
            rows={rows}
            disabled={disabled}
            placeholder={placeholder}
            aria-label={placeholder}
            className="w-full resize-none bg-transparent py-1.5 text-[15px] leading-relaxed outline-none placeholder:text-faint disabled:text-sub lg:min-h-[260px] lg:text-[16px]"
          />
        )}
      </div>
      {help && <div className="mt-2.5">{help}</div>}
      {speech.error && (
        <p className="mt-2 text-[13px] leading-relaxed text-sub" role="status">
          {speech.error}
        </p>
      )}
    </div>
  );
}

/**
 * 듣는 동안의 답. 낱말마다 버튼이라 눌러서 고를 수 있다.
 * 말이 들어갈 자리를 늘 보여 준다: 고른 낱말은 라벤더 면으로, 그 밖에는 깜빡이는 막대로. 지금 들리는 말은 그 자리에 옅게 적는다.
 * 글자 크기와 줄 간격, 높이는 글 칸과 같게 해서 듣기를 켜고 끌 때 화면이 움직이지 않는다.
 * 글 칸(textarea)처럼 줄 안에 놓아서(inline-block) 칸 아래에 생기는 틈까지 같게 한다
 */
function SpokenWords({
  draft,
  interim,
  rows,
  disabled,
  onSelect,
}: {
  draft: SpokenDraft;
  interim: string;
  rows: number;
  disabled?: boolean;
  onSelect: (range: Range) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { text } = draft;
  const target = insertionTarget(draft);
  const atEnd = target.kind === "end";

  // 끝에 이어 말하는 동안에는 새로 들어온 말이 보이게 아래로 따라간다
  useEffect(() => {
    if (atEnd && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [atEnd, text, interim]);

  const mark = target.kind === "word" ? target.range.end : target.kind === "caret" ? Math.min(target.at, text.length) : text.length;
  const lead = interim && mark > 0 && !/\s/.test(text[mark - 1]) ? " " : "";
  const trail = interim && mark < text.length && !/\s/.test(text[mark]) ? " " : "";
  const marker = (
    <span key="mark">
      {interim && (
        <span className="text-soft">
          {lead}
          {interim}
          {trail}
        </span>
      )}
      {target.kind !== "word" && (
        <span
          aria-hidden="true"
          className="ml-px inline-block h-[1.15em] w-0.5 translate-y-[0.2em] animate-pulse rounded-full bg-accent motion-reduce:animate-none"
        />
      )}
    </span>
  );

  const nodes: ReactNode[] = [];
  let pos = 0;
  let placed = false;
  for (const word of wordRanges(text)) {
    if (!placed && mark <= word.start) {
      const at = Math.max(pos, mark);
      nodes.push(text.slice(pos, at), marker, text.slice(at, word.start));
      placed = true;
    } else {
      nodes.push(text.slice(pos, word.start));
    }
    const isPicked = same(draft.selection, word);
    const replacing = interim !== "" && target.kind === "word" && same(target.range, word);
    nodes.push(
      <button
        key={word.start}
        type="button"
        aria-pressed={isPicked}
        disabled={disabled}
        onClick={() => onSelect(word)}
        className={`relative -mx-0.5 rounded-md px-0.5 transition-[background-color] duration-150 before:absolute before:inset-x-0 before:-inset-y-1 ${
          isPicked ? "bg-accent-soft ring-1 ring-accent" : "active:bg-surface"
        } ${replacing ? "text-soft line-through" : ""}`}
      >
        {text.slice(word.start, word.end)}
      </button>,
    );
    pos = word.end;
  }
  nodes.push(text.slice(pos));
  if (!placed) nodes.push(marker);

  return (
    <div
      ref={box}
      role="group"
      aria-label="말한 답. 틀린 낱말을 누르고 다시 말하면 고칠 수 있어요"
      style={{ "--h": `calc(${rows} * 1lh + 0.75rem)` } as CSSProperties}
      className="inline-block h-(--h) w-full overflow-x-hidden overflow-y-auto py-1.5 text-[15px] leading-relaxed whitespace-pre-wrap lg:h-[max(260px,var(--h))] lg:text-[16px]"
    >
      {text === "" && interim === "" && <span className="text-faint">듣고 있어요. 말해 보세요 </span>}
      {nodes}
    </div>
  );
}

/**
 * 화면 아래의 큰 마이크 버튼. 모바일에서 한 손으로 누르기 쉽게 주 버튼과 같은 높이로 둔다.
 * 주 버튼은 화면마다 하나라서 이 버튼은 라벤더 선으로 두르고, 듣는 동안에만 라벤더 면으로 채운다.
 * 음성 인식을 지원하지 않는 브라우저에서는 보이지 않는다
 */
export function MicButton({ spoken, disabled }: { spoken: Spoken; disabled?: boolean }) {
  const { speech, dispatch } = spoken;
  if (!speech.supported || disabled) return null;
  return (
    <button
      type="button"
      onClick={() => {
        // 듣기를 멈추면 낱말을 누르는 면이 사라진다. 보이지 않는 낱말이 고른 채로 남지 않게 푼다
        if (speech.listening) dispatch({ type: "release" });
        speech.toggle();
      }}
      aria-pressed={speech.listening}
      className={`flex h-14 w-full items-center justify-center gap-2 rounded-full border text-[17px] font-semibold transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 ${
        speech.listening ? "btn-primary border-transparent text-white" : "border-accent-line text-accent-ink active:bg-accent-soft"
      }`}
    >
      <MicIcon />
      {speech.listening ? "말하기 멈추기" : "말로 답하기"}
    </button>
  );
}

"use client";

import { MicIcon } from "@/components/ui/icons";
import { useSpeechInput } from "@/lib/useSpeechInput";

type Speech = ReturnType<typeof useSpeechInput>;

const join = (a: string, b: string) => (a && b ? `${a} ${b}` : a || b);

/** 말한 글을 지금 칸의 글 뒤에 이어 붙이는 음성 입력. 마이크 버튼과 칸이 떨어져 있어서 화면이 들고 있다가 둘에 넘긴다 */
export function useSpokenDraft(value: string, onChange: (value: string) => void): Speech {
  return useSpeechInput((text) => onChange(join(value, text)));
}

/**
 * 적거나 말해서 답하는 칸. 마이크는 엄지가 닿는 화면 아래의 `MicButton`이 켠다.
 * 듣는 동안에는 지금 들리는 말을 칸에 바로 이어 보여 주고, 그동안은 손으로 고칠 수 없다.
 * 인식이 안 되면 칸 아래에 이유를 적는다.
 */
export function SpokenInput({
  id,
  value,
  onChange,
  speech,
  placeholder,
  rows = 3,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  speech: Speech;
  placeholder: string;
  rows?: number;
  disabled?: boolean;
}) {
  return (
    <div>
      <div className="field rounded-2xl border border-accent-line px-4 py-2 focus-within:border-accent">
        <textarea
          id={id}
          value={speech.listening ? join(value, speech.interim) : value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          disabled={disabled}
          readOnly={speech.listening}
          placeholder={speech.listening ? "듣고 있어요. 말해 보세요" : placeholder}
          aria-label={placeholder}
          className="w-full resize-none bg-transparent py-1.5 text-[15px] leading-relaxed outline-none placeholder:text-faint disabled:text-sub lg:min-h-[260px] lg:text-[16px]"
        />
      </div>
      {speech.error && (
        <p className="mt-2 text-[13px] leading-relaxed text-sub" role="status">
          {speech.error}
        </p>
      )}
    </div>
  );
}

/**
 * 화면 아래의 큰 마이크 버튼. 모바일에서 한 손으로 누르기 쉽게 주 버튼과 같은 높이로 둔다.
 * 주 버튼은 화면마다 하나라서 이 버튼은 라벤더 선으로 두르고, 듣는 동안에만 라벤더 면으로 채운다.
 * 음성 인식을 지원하지 않는 브라우저에서는 보이지 않는다
 */
export function MicButton({ speech, disabled }: { speech: Speech; disabled?: boolean }) {
  if (!speech.supported || disabled) return null;
  return (
    <button
      type="button"
      onClick={speech.toggle}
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

"use client";

import { MicIcon } from "@/components/ui/icons";
import { useSpeechInput } from "@/lib/useSpeechInput";

const join = (a: string, b: string) => (a && b ? `${a} ${b}` : a || b);

/**
 * 적거나 말해서 답하는 칸.
 * 듣는 동안에는 지금 들리는 말을 칸에 바로 이어 보여 주고, 그동안은 손으로 고칠 수 없다.
 * 인식이 안 되면 칸 아래에 이유를 적는다.
 */
export function SpokenInput({
  id,
  value,
  onChange,
  placeholder,
  rows = 3,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  rows?: number;
  disabled?: boolean;
}) {
  const speech = useSpeechInput((text) => onChange(join(value, text)));
  return (
    <div>
      <div className="flex items-start gap-1 rounded-2xl border border-accent-line py-2 focus-within:border-accent pr-1.5 pl-4">
        <textarea
          id={id}
          value={speech.listening ? join(value, speech.interim) : value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          disabled={disabled}
          readOnly={speech.listening}
          placeholder={speech.listening ? "듣고 있어요. 말해 보세요" : placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-relaxed outline-none placeholder:text-faint disabled:text-sub"
        />
        {speech.supported && !disabled && (
          <button
            type="button"
            onClick={speech.toggle}
            aria-label={speech.listening ? "말하기 멈추기" : "말로 답하기"}
            aria-pressed={speech.listening}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full ${speech.listening ? "bg-accent text-white" : ""}`}
          >
            <MicIcon />
          </button>
        )}
      </div>
      {speech.error && (
        <p className="mt-2 text-[13px] leading-relaxed text-sub" role="status">
          {speech.error}
        </p>
      )}
    </div>
  );
}

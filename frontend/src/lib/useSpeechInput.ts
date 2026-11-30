"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useClientValue } from "./useRemote";

/*
 * 브라우저 음성 인식(Web Speech API)으로 말한 답을 글로 받는다.
 * 지원하지 않는 브라우저에서는 supported=false라 마이크 버튼을 숨긴다.
 * 말하는 동안에는 아직 확정되지 않은 글(interim)을 바로 보여 주고, 인식이 안 되면 이유를 말해 준다.
 * 아무 표시 없이 꺼지면 고장인지 내 마이크 문제인지 알 수 없기 때문이다.
 */

interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

interface RecognitionErrorEvent {
  error: string;
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** 인식이 멈춘 이유를 사용자가 고칠 수 있는 말로 바꾼다. 스스로 멈춘 것(aborted)은 알리지 않는다 */
export function speechErrorMessage(error: string): string | null {
  switch (error) {
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "마이크를 쓸 수 없어요. 주소창 왼쪽의 사이트 설정에서 마이크를 허용해 주세요.";
    case "audio-capture":
      return "마이크를 찾지 못했어요. 마이크가 연결되어 있는지 확인해 주세요.";
    case "no-speech":
      return "소리가 들리지 않았어요. 컴퓨터의 입력 장치가 지금 쓰는 마이크로 되어 있는지 확인해 주세요.";
    case "network":
      return "음성 인식 서버에 연결하지 못했어요. 잠시 뒤에 다시 해 보거나 글로 적어 주세요.";
    case "language-not-supported":
      return "이 브라우저는 한국어 음성 인식을 지원하지 않아요. 글로 적어 주세요.";
    default:
      return "음성 인식이 멈췄어요. 다시 눌러 보거나 글로 적어 주세요.";
  }
}

/** 안드로이드 Chrome은 이어 듣기에서 같은 말을 여러 번 돌려준다. 거기서는 한 번 말할 때마다 끊는다 */
function canListenContinuously(): boolean {
  return typeof navigator !== "undefined" && !/Android/i.test(navigator.userAgent);
}

export function useSpeechInput(onText: (text: string) => void) {
  // 지원 여부는 브라우저에서만 알 수 있다
  const supported = useClientValue(() => recognitionCtor() !== null, false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  useEffect(() => () => recognition.current?.stop(), []);

  const toggle = useCallback(() => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "ko-KR";
    r.interimResults = true;
    r.continuous = canListenContinuously();
    r.onresult = (event) => {
      let final = "";
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) final += text;
        else pending += text;
      }
      if (final.trim()) onTextRef.current(final.trim());
      setInterim(pending.trim());
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
    };
    r.onerror = (event) => setError(speechErrorMessage(event.error));
    recognition.current = r;
    setError(null);
    setInterim("");
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      setError(speechErrorMessage("unknown"));
    }
  }, [listening]);

  return { supported, listening, interim, error, toggle };
}

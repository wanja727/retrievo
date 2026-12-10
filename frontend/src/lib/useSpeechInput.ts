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
  abort?(): void;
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

/**
 * 안드로이드 Chrome은 이어 듣기(continuous)에서 같은 말을 여러 번 돌려준다.
 * 거기서는 한 문장마다 인식기가 끝나게 두고, 사용자가 멈출 때까지 새 인식기로 다시 듣는다
 */
function canListenContinuously(): boolean {
  return typeof navigator !== "undefined" && !/Android/i.test(navigator.userAgent);
}

/** 이만큼 아무 말이 없으면 듣기를 끈다. 켜 둔 채 자리를 떠도 마이크가 계속 열려 있지 않게 한다 */
const IDLE_LIMIT_MS = 2 * 60 * 1000;
const IDLE_MESSAGE = "2분 동안 말이 없어서 듣기를 멈췄어요. 이어서 말하려면 마이크를 다시 눌러 주세요.";

/** 듣는 동안 일어나는 일. onHear는 말이 들릴 때마다, onQuiet은 인식기 하나가 끝날 때마다 부른다 */
export interface SpeechEvents {
  onHear?: () => void;
  onQuiet?: () => void;
}

export function useSpeechInput(onText: (text: string) => void, events?: SpeechEvents) {
  // 지원 여부는 브라우저에서만 알 수 있다
  const supported = useClientValue(() => recognitionCtor() !== null, false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  const eventsRef = useRef(events);

  useEffect(() => {
    onTextRef.current = onText;
    eventsRef.current = events;
  }, [onText, events]);

  /** 사용자가 듣기를 켜 둔 상태인가. 브라우저가 스스로 끊어도 이것이 참이면 다시 듣는다 */
  const wanted = useRef(false);
  /** 마지막으로 말이 들린 때 */
  const heardAt = useRef(0);
  const restart = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      wanted.current = false;
      if (restart.current) clearTimeout(restart.current);
      recognition.current?.stop();
    },
    [],
  );

  const toggle = useCallback(() => {
    if (listening) {
      wanted.current = false;
      if (restart.current) {
        // 다시 듣기를 기다리는 사이에 멈췄다. 끝났다고 알려 줄 인식기가 없으니 여기서 끈다
        clearTimeout(restart.current);
        restart.current = null;
        setListening(false);
        setInterim("");
      } else {
        recognition.current?.stop();
      }
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;

    const finish = (message: string | null) => {
      wanted.current = false;
      setListening(false);
      setInterim("");
      if (message) setError(message);
    };
    /** 인식기는 한 번 끝나면 다시 쓰지 못한다. 이어 들을 때마다 새로 만든다 */
    const begin = () => {
      restart.current = null;
      const r = new Ctor();
      let failure: string | null = null;
      r.lang = "ko-KR";
      r.interimResults = true;
      r.continuous = canListenContinuously();
      r.onresult = (event) => {
        heardAt.current = Date.now();
        // 말이 들어갈 자리는 말이 들리기 시작할 때 정해진다. 확정된 글을 넘기기 전에 먼저 알린다
        eventsRef.current?.onHear?.();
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
      r.onerror = (event) => {
        failure = event.error;
      };
      r.onend = () => {
        if (recognition.current !== r) return;
        setInterim("");
        eventsRef.current?.onQuiet?.();
        if (!wanted.current) {
          finish(null);
          return;
        }
        // 한 문장이 끝났거나 말이 없어서 브라우저가 끊은 것은 생각하는 중일 수 있다. 사용자가 멈출 때까지 다시 듣는다
        const quiet = failure === null || failure === "no-speech";
        const idle = Date.now() - heardAt.current;
        if (quiet && idle < IDLE_LIMIT_MS) {
          restart.current = setTimeout(begin, 250);
          return;
        }
        finish(quiet ? (idle >= IDLE_LIMIT_MS ? IDLE_MESSAGE : speechErrorMessage(failure ?? "aborted")) : speechErrorMessage(failure!));
      };
      recognition.current = r;
      try {
        r.start();
      } catch {
        finish(speechErrorMessage("unknown"));
      }
    };

    wanted.current = true;
    heardAt.current = Date.now();
    setError(null);
    setInterim("");
    setListening(true);
    begin();
  }, [listening]);

  /**
   * 듣기를 바로 끈다. 멈추기(toggle)와 달리 아직 확정되지 않은 말을 버리고, 인식기가 끝나기를 기다리지 않는다.
   * 손으로 고치려고 자판을 열 때 쓴다. 자판으로 적는 글에 뒤늦게 온 말이 끼어들면 안 되기 때문이다
   */
  const cancel = useCallback(() => {
    wanted.current = false;
    if (restart.current) {
      clearTimeout(restart.current);
      restart.current = null;
    }
    const r = recognition.current;
    recognition.current = null;
    if (r) {
      r.onresult = null;
      r.onerror = null;
      r.onend = null;
      try {
        if (r.abort) r.abort();
        else r.stop();
      } catch {
        // 이미 끝난 인식기다
      }
    }
    setListening(false);
    setInterim("");
    eventsRef.current?.onQuiet?.();
  }, []);

  return { supported, listening, interim, error, toggle, cancel };
}

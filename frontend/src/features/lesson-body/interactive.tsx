"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FeedbackSheet, useFeedbackAccess, type FeedbackTarget } from "@/components/ui/Feedback";
import { lessonSiteUrl } from "@/lib/lessonProgress";
import { inlineCode } from "@/lib/lessonText";
import type { QuizData } from "@/lib/lessonData";

/*
 * 레슨 본문에서 누르는 것들. 본문 자체는 서버에서 HTML로 그리고(LessonBody), 여기 있는 것만 브라우저에서 움직인다.
 * dev-lessons의 CoreQuestionKit.astro(window.Lesson)와 CiOutput.astro를 옮겼다. 푼 것은 기록하지 않는 연습이다.
 */

function store(key: string, value?: string): string | null {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서는 기억하지 않는다
  }
  return null;
}

/* ---------- 의견 보내기 ---------- */

/**
 * 본문의 구역이나 문제 아래에 두는 작은 글 버튼. 누르면 의견을 적는 시트가 열린다 (components/ui/Feedback.tsx).
 * 로그인한 사람에게만 보인다. 본문은 서버가 먼저 그리므로, 로그인을 확인하기 전과 로그인하지 않은 사람에게는
 * 자리만 잡아 두고 보이지 않게 한다: 읽는 도중에 버튼이 생기며 글이 밀리지 않는다.
 * 시트는 본문 밖(body)에 그린다: 본문 안에 두면 .lesson-doc의 글 모양이 시트에 번진다
 */
export function LessonFeedback({ target, label }: { target: FeedbackTarget; label: string }) {
  const can = useFeedbackAccess();
  const [open, setOpen] = useState(false);
  return (
    <div className="opinion" data-off={can ? undefined : ""}>
      <button type="button" onClick={() => setOpen(true)} disabled={!can}>
        {label}
      </button>
      {open && createPortal(<FeedbackSheet target={target} onClose={() => setOpen(false)} />, document.body)}
    </div>
  );
}

/* ---------- 먼저 예측해 보기 ---------- */

interface PredictConfig {
  storageKey: string;
  answer: string;
  wrong: string;
  labels: Record<string, string>;
}
const PredictContext = createContext<{ picked: string | null; pick: (v: string) => void; config: PredictConfig } | null>(
  null,
);

/** 예측을 고른 값. 고른 값을 기억해 두었다가 답을 밝히는 질문(PredictResult)에서 맞았는지 알려 준다 */
export function PredictProvider({ config, children }: { config: PredictConfig; children: ReactNode }) {
  const [picked, setPicked] = useState<string | null>(null);
  // 기억해 둔 예측은 브라우저에서만 읽을 수 있다. 서버가 그린 HTML과 맞추려고 처음에는 비워 두고 뒤에 채운다
  useEffect(() => {
    const saved = store(config.storageKey);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 하이드레이션 뒤에 저장된 값을 한 번 반영한다
    if (saved) setPicked(saved);
  }, [config.storageKey]);
  const pick = (v: string) => {
    setPicked(v);
    store(config.storageKey, v);
  };
  return <PredictContext.Provider value={{ picked, pick, config }}>{children}</PredictContext.Provider>;
}

/**
 * 예측의 보기. 고르면 확인 문제(Quiz)처럼 바로 맞았는지와 해설을 보여 준다.
 * 해설은 레슨 자료의 predict.explain이다. LessonBody가 HTML로 바꿔 넘기고, 답을 밝히는 질문(reveal)도 함께 넘긴다.
 */
export function PredictChoices({
  options,
  explainHtml,
  reveal,
}: {
  options: { value: string; label: string }[];
  explainHtml?: string;
  reveal?: { id: string; label: string };
}) {
  const ctx = useContext(PredictContext);
  const picked = ctx?.picked ?? null;
  const right = picked !== null && picked === ctx?.config.answer;
  const answerLabel = ctx ? (ctx.config.labels[ctx.config.answer] ?? ctx.config.answer) : "";
  return (
    <>
      <div className="choice-row">
        {options.map((o) => (
          <button
            key={o.value}
            className="chip"
            type="button"
            aria-pressed={picked === o.value}
            onClick={() => ctx?.pick(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {picked !== null && (
        <div className={`feedback ${right ? "right" : "wrong"}`} role="status">
          <strong>{right ? "맞아요." : `정답은 "${answerLabel}"이에요.`}</strong>
          {explainHtml && <p dangerouslySetInnerHTML={{ __html: explainHtml }} />}
          {reveal && (
            <a className="back-link" href={`#${reveal.id}`}>
              {reveal.label}에서 자세히 보기
            </a>
          )}
        </div>
      )}
    </>
  );
}

export function PredictResult() {
  const ctx = useContext(PredictContext);
  if (!ctx?.picked) return null;
  const { picked, config } = ctx;
  return (
    <span className="muted">
      {picked === config.answer
        ? "예측이 맞았어요."
        : config.wrong.replace("{value}", picked).replace("{label}", config.labels[picked] ?? picked)}
    </span>
  );
}

/* ---------- 장마다 확인 문제 ---------- */

function Code({ text }: { text: string }) {
  return <span dangerouslySetInnerHTML={{ __html: inlineCode(text) }} />;
}

/** 질문 하나를 읽은 뒤 바로 확인하는 문제. 기록하지 않는 연습이다. slug와 section은 의견을 남길 때 이 문제가 있는 곳을 가리킨다 */
export function Quiz({ quiz, slug, section }: { quiz: QuizData; slug: string; section: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const answer = quiz.answer - 1;
  const right = picked === answer;
  return (
    <div className="panel quiz">
      <span className="label">확인</span>
      <p>
        <Code text={quiz.q} />
      </p>
      <div className="opts">
        {quiz.options.map((o, i) => (
          <button key={i} type="button" className="chip" aria-pressed={picked === i} onClick={() => setPicked(i)}>
            <Code text={o} />
          </button>
        ))}
      </div>
      {picked !== null && (
        <div className={`feedback ${right ? "right" : "wrong"}`} role="status">
          <Code text={(right ? "맞아요. " : `정답은 "${quiz.options[answer]}"이에요. `) + quiz.explain} />
        </div>
      )}
      <LessonFeedback
        label="이 문제에 의견 보내기"
        target={{
          surface: "LESSON_QUIZ",
          lessonKey: slug,
          section,
          about: quiz.q,
          context: {
            문제: quiz.q,
            보기: quiz.options.map((o, i) => `${i + 1}. ${o}`).join("\n"),
            정답: quiz.options[answer],
            해설: quiz.explain,
            "고른 답": picked === null ? "아직 고르지 않음" : quiz.options[picked],
          },
        }}
      />
    </div>
  );
}

/* ---------- 보지 않고 답하기 ---------- */

export function RecallList({ items }: { items: { id: string; q: string; a: string }[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  return (
    <div className="panel">
      {items.map((r, i) => {
        const shown = open.has(r.id);
        return (
          <div className="recall" key={r.id}>
            <h3>
              {i + 1}. {r.q}
            </h3>
            <div>
              <button
                className="btn"
                type="button"
                disabled={shown}
                onClick={() => setOpen((s) => new Set(s).add(r.id))}
              >
                {shown ? "모범 답을 열었어요" : "모범 답 보기"}
              </button>
            </div>
            {shown && (
              <div className="model-a">
                <p>{r.a}</p>
                <a className="back-link" href={`#${r.id}`}>
                  막혔다면 질문 {i + 1}의 결론 다시 보기
                </a>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 면접 질문의 모범 답. 말해 본 뒤에 연다 */
export function ModelAnswer({ model }: { model: { label: string; text: string }[] }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <div>
        <button className="btn primary" type="button" disabled={shown} onClick={() => setShown(true)}>
          {shown ? "모범 답을 열었어요" : "모범 답 보기"}
        </button>
      </div>
      {shown && (
        <div className="panel model">
          <dl>
            {model.map((m) => (
              <div key={m.label} className="contents">
                <dt>{m.label}</dt>
                <dd>{m.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </>
  );
}

/* ---------- CI에서 실제로 돌린 출력 ---------- */

interface CiFile {
  outputs?: Record<string, string>;
  recordedAt?: string;
  javaVersion?: string;
  commit?: string;
}
const ciCache = new Map<string, Promise<CiFile>>();
function loadCi(lesson: string): Promise<CiFile> {
  // 검증 테스트의 출력은 dev-lessons CI가 만들어 GitHub Pages(/ci/<레슨>.json)에 올린다
  const src = lessonSiteUrl(`/ci/${encodeURIComponent(lesson)}.json`);
  let p = ciCache.get(src);
  if (!p) {
    p = fetch(src).then((r) => (r.ok ? (r.json() as Promise<CiFile>) : Promise.reject(new Error(String(r.status)))));
    p.catch(() => ciCache.delete(src));
    ciCache.set(src, p);
  }
  return p;
}

/** CI에서 검증 테스트가 실제로 낸 출력. 답을 먼저 생각하게, 누르기 전에는 숨긴다 */
export function CiOutput({
  lesson,
  outputKey,
  label = "CI에서 실제로 돌린 출력 보기",
  source,
}: {
  lesson: string;
  outputKey: string;
  label?: string;
  source?: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | { text: string; meta: string }>("idle");
  const open = async () => {
    setState("loading");
    try {
      const data = await loadCi(lesson);
      const when = data.recordedAt ? new Date(data.recordedAt).toLocaleString("ko-KR") : "";
      const commit = data.commit && data.commit !== "local" ? `, 커밋 ${String(data.commit).slice(0, 7)}` : "";
      setState({
        text: data.outputs?.[outputKey] ?? "이 출력은 아직 기록되지 않았어요.",
        meta: `GitHub Actions, Java ${data.javaVersion ?? ""}, ${when}${commit}`,
      });
    } catch {
      setState({ text: "CI 출력을 불러오지 못했어요. 잠시 뒤에 다시 열어 보세요.", meta: "" });
    }
  };
  const done = typeof state === "object";
  return (
    <div className="ci-out">
      <button className="btn" type="button" disabled={state !== "idle"} onClick={open}>
        {done ? "실제 출력" : label}
      </button>
      {done && (
        <div className="ci-body">
          <pre className="ci-text">{state.text}</pre>
          {state.meta && <p className="ci-meta muted">{state.meta}</p>}
          {source && (
            <p className="ci-meta muted">
              출력을 만든 테스트: <code>{source}</code>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

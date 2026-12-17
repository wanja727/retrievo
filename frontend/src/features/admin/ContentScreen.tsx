"use client";

import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { LoadError } from "@/components/ui/LoadError";
import { SessionTopBar } from "@/components/ui/SessionTopBar";
import { api, ApiError, type AdminCoreQuestion, type AdminLesson, type AdminProblem, type QuestionType } from "@/lib/api";
import { contentHref, findContent, matchesContent, type ContentFound, type PreviewKind } from "@/lib/adminContent";
import { blankPoints, freeHints, recallLines } from "@/lib/blanks";
import { describeAnswer } from "@/lib/grading";
import { PreviewSolve } from "@/lib/solveApi";
import { useRemote } from "@/lib/useRemote";
import { Inline } from "../cards/parts";
import { BlankReview } from "../check/BlankReview";
import { ExplainFlow } from "../check/ExplainFlow";
import { QuestionFlow } from "../solve/QuestionFlow";

/** 관리자가 아니면 null. 화면은 없는 주소처럼 404를 보여 준다 */
const fetchContent = async (): Promise<AdminLesson[] | null> => {
  try {
    return await api.adminContent();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};

const TYPE_LABEL: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: "객관식",
  OX: "OX",
  CODE_PREDICT: "코드 예측",
  LINE_PICK: "줄 고르기",
  DESCRIPTIVE: "서술형",
};

/**
 * 콘텐츠 둘러보기 (/admin/content, 2026-12-18). 모든 레슨의 핵심 질문과 문제를 운영자의 학습 진행과 상관없이 열어 본다.
 * - 목록: 과정, 레슨, 핵심 질문, 문제. 정답과 해설, 포인트, 빈칸 문장의 원문을 그 자리에서 펼쳐 본다
 * - 풀어 보기: 학습자가 보는 화면 그대로 연다 (문제 풀이, 빈칸 채우기, 말로 답하기, 카드).
 *   답은 채점만 하고 기록하지 않는다 (lib/solveApi.tsx의 PreviewSolve). 운영자의 복습 일정과 지표가 바뀌지 않는다
 * - 학습자 의견(/admin/feedback)의 "열어 보기"가 이 화면으로 온다: 주소의 open이 문제나 질문의 키, as가 여는 방식이다.
 *   as가 없으면 목록에서 그 자리를 펼쳐 보인다
 * 말로 답하기는 학습자에게는 입구를 닫아 두었지만(면접 대비) 여기서는 열린다. 글로 낸 답은 채점 모델을 실제로 부르고, 그 비용은 운영 지표의 채점 비용에 잡힌다.
 */
export function ContentScreen() {
  const [state, retry] = useRemote(fetchContent);
  const params = useSearchParams();
  const router = useRouter();
  const open = params.get("open");
  const as = params.get("as") as PreviewKind | null;

  if (state.status === "error") {
    return <LoadError what="콘텐츠를" message={state.message} onRetry={retry} />;
  }
  if (state.status === "ready" && state.data === null) notFound();
  const lessons = state.status === "ready" ? state.data : null;

  const found = lessons && open ? findContent(lessons, open) : null;
  if (lessons && found && as) {
    // 미리보기를 닫으면 목록의 그 자리로 돌아간다
    return <Preview lessons={lessons} found={found} kind={as} onClose={() => router.push(contentHref(open ?? ""))} />;
  }
  return <ContentList lessons={lessons} focus={open} missing={!!lessons && !!open && !found} />;
}

function ContentList({ lessons, focus, missing }: { lessons: AdminLesson[] | null; focus: string | null; missing: boolean }) {
  const [query, setQuery] = useState("");
  /** 펼쳐 둔 레슨. 찾는 말이 있거나 의견에서 넘어온 레슨은 여기 없어도 펼친다 */
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const found = lessons && focus ? findContent(lessons, focus) : null;

  // 의견에서 넘어왔으면 그 자리가 보이게 한다
  useEffect(() => {
    if (!found || !focus) return;
    document.getElementById(focus)?.scrollIntoView({ block: "center" });
  }, [found, focus]);

  const q = query.trim();
  const shown = useMemo(() => (lessons ?? []).filter((l) => matchesContent(l, q)), [lessons, q]);
  const units = useMemo(() => {
    const map = new Map<string, AdminLesson[]>();
    for (const lesson of shown) map.set(lesson.unit, [...(map.get(lesson.unit) ?? []), lesson]);
    return [...map.entries()];
  }, [shown]);
  const total = lessons
    ? `레슨 ${lessons.length}개, 핵심 질문 ${lessons.reduce((n, l) => n + l.coreQuestions.length, 0)}개, 문제 ${lessons.reduce((n, l) => n + l.problems.length, 0)}개`
    : "";

  return (
    <main className="min-h-dvh bg-white">
      <div className="mx-auto max-w-[1200px] px-8 pt-6 pb-12">
        <header className="flex items-start justify-between gap-6">
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.3px]">콘텐츠 둘러보기</h1>
            <p className="mt-2 max-w-[720px] text-[15px] leading-relaxed text-muted">
              모든 레슨의 핵심 질문과 문제예요. 내 학습 진행과 상관없이 열어 볼 수 있어요. 풀어 보면 학습자가 보는 화면이
              그대로 열리고, 낸 답은 채점만 하고 기록하지 않아요.
            </p>
            {total && <p className="mt-1 text-[13px] text-soft tabular-nums">{total}</p>}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="레슨, 질문, 문제의 글이나 키로 찾기"
            aria-label="콘텐츠 찾기"
            className="h-10 w-[320px] shrink-0 rounded-full border border-line-strong px-4 text-[14px]"
          />
        </header>

        {missing && (
          <p role="status" className="card mt-4 px-5 py-4 text-[14px] leading-relaxed text-sub">
            <span className="font-mono text-[12px] break-all">{focus}</span> 는 지금의 콘텐츠에 없어요. 그 뒤에 키를 바꿨거나
            지운 문제예요.
          </p>
        )}

        {!lessons ? (
          <div aria-busy="true" aria-label="불러오는 중" className="mt-4 grid gap-3">
            <div className="card h-16" />
            <div className="card h-16" />
            <div className="card h-16" />
          </div>
        ) : shown.length === 0 ? (
          <p className="card mt-4 px-5 py-8 text-center text-[15px] text-muted">찾는 말이 들어 있는 콘텐츠가 없어요.</p>
        ) : (
          units.map(([unit, list]) => (
            <section key={unit} className="mt-6" aria-label={unit}>
              <h2 className="text-[13px] font-semibold text-soft">{unit}</h2>
              <div className="mt-2 grid gap-2">
                {list.map((lesson) => (
                  <LessonCard
                    key={lesson.id}
                    lesson={lesson}
                    focus={found?.lesson.id === lesson.id ? focus : null}
                    open={opened.has(lesson.id) || q !== "" || found?.lesson.id === lesson.id}
                    onToggle={(on) =>
                      setOpened((before) => {
                        const next = new Set(before);
                        if (on) next.add(lesson.id);
                        else next.delete(lesson.id);
                        return next;
                      })
                    }
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </main>
  );
}

const PILL = "rounded-full border border-accent-line px-3 py-1 text-[12px] font-medium whitespace-nowrap text-accent-ink hover:bg-accent-soft active:bg-accent-soft";
const TAG = "rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-sub";

function LessonCard({
  lesson,
  focus,
  open,
  onToggle,
}: {
  lesson: AdminLesson;
  focus: string | null;
  open: boolean;
  onToggle: (open: boolean) => void;
}) {
  const loose = lesson.problems.filter((p) => !p.coreQuestionKey);
  return (
    <details className="card" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary className="flex cursor-pointer items-center gap-3 px-5 py-3.5">
        <span className="text-[15px] font-semibold tracking-[-0.2px]">{lesson.title}</span>
        <span className="font-mono text-[11px] text-soft">{lesson.key}</span>
        <span className="ml-auto text-[12px] text-soft tabular-nums">
          질문 {lesson.coreQuestions.length}, 문제 {lesson.problems.length}
        </span>
      </summary>
      {open && (
        <div className="border-t border-line px-5 pt-3 pb-4">
          <p className="flex flex-wrap items-center gap-2 text-[12px] text-soft">
            <a href={`/lessons/${lesson.slug}`} target="_blank" rel="noreferrer" className={PILL}>
              레슨 본문 열기
            </a>
            {lesson.concepts.length > 0 && <span>개념: {lesson.concepts.join(", ")}</span>}
          </p>
          <ul className="mt-1">
            {lesson.coreQuestions.map((core) => (
              <CoreRow
                key={core.id}
                lesson={lesson}
                core={core}
                problems={lesson.problems.filter((p) => p.coreQuestionKey === core.key)}
                focus={focus}
              />
            ))}
          </ul>
          {loose.length > 0 && (
            <div className="mt-3 border-t border-line pt-3">
              <h3 className="text-[13px] font-semibold text-sub">핵심 질문 하나에 묶이지 않은 문제 (coreQuestion이 all이거나 없음)</h3>
              <ul className="mt-1">
                {loose.map((problem) => (
                  <ProblemRow key={problem.questionVersionId} problem={problem} focus={focus} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </details>
  );
}

/** 의견에서 넘어온 자리는 라벤더 면으로 알린다 */
const focused = (on: boolean) => (on ? "rounded-2xl bg-accent-soft px-3" : "");

function CoreRow({
  lesson,
  core,
  problems,
  focus,
}: {
  lesson: AdminLesson;
  core: AdminCoreQuestion;
  problems: AdminProblem[];
  focus: string | null;
}) {
  const canBlank = blankPoints({ blanks: core.blanks }) !== null;
  const canExplain = !!core.points && core.points.length > 0;
  return (
    <li className="border-t border-line py-3 first:border-t-0">
      <div id={core.key} className={`flex items-start justify-between gap-4 py-1 ${focused(focus === core.key)}`}>
        <div className="min-w-0">
          <p className="text-[15px] leading-relaxed font-semibold">
            <span className="mr-2 font-mono text-[12px] font-normal text-soft">{core.anchor}</span>
            {core.text}
            {!core.active && <span className={`ml-2 ${TAG}`}>꺼진 질문</span>}
          </p>
          <details className="mt-1">
            <summary className="cursor-pointer text-[12px] font-medium text-accent-ink">모범 답, 포인트, 빈칸 문장 보기</summary>
            <dl className="mt-2 grid grid-cols-[80px_1fr] gap-x-3 gap-y-2 rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed">
              <Field name="모범 답">{core.answer ?? "적지 않았어요"}</Field>
              <Field name="포인트">{core.points ? <Lines lines={core.points} /> : "적지 않았어요"}</Field>
              <Field name="빈칸 문장">
                {core.blanks ? <Lines lines={core.blanks} mono /> : "적지 않았어요"}
                {core.blanks && !canBlank && " (빈칸이 없는 줄이 있어 빈칸 채우기로 내지 않아요)"}
              </Field>
            </dl>
          </details>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <a href={`/lessons/${lesson.slug}#${core.anchor}`} target="_blank" rel="noreferrer" className={PILL}>
            본문의 이 구역
          </a>
          {canBlank && (
            <Link href={contentHref(core.key, "blank")} className={PILL}>
              빈칸 채우기
            </Link>
          )}
          {canExplain && (
            <>
              <Link href={contentHref(core.key, "explain")} className={PILL}>
                말로 답하기
              </Link>
              <Link href={contentHref(core.key, "card")} className={PILL}>
                카드
              </Link>
            </>
          )}
        </div>
      </div>
      {problems.length > 0 && (
        <ul className="mt-1 ml-6 border-l border-line pl-4" aria-label={`${lesson.title} ${core.anchor}의 문제`}>
          {problems.map((problem) => (
            <ProblemRow key={problem.questionVersionId} problem={problem} focus={focus} />
          ))}
        </ul>
      )}
    </li>
  );
}

function ProblemRow({ problem, focus }: { problem: AdminProblem; focus: string | null }) {
  const gradable = problem.purpose === "JUDGMENT" && problem.answer !== null;
  return (
    <li id={problem.key} className={`flex items-start justify-between gap-4 py-2 ${focused(focus === problem.key)}`}>
      <div className="min-w-0">
        <p className="text-[14px] leading-relaxed">
          <span className="mr-2 font-mono text-[12px] text-soft">{problem.key.slice(problem.key.lastIndexOf("/") + 1)}</span>
          {problem.body}
        </p>
        <p className="mt-1 flex flex-wrap gap-1.5">
          <span className={TAG}>{TYPE_LABEL[problem.type]}</span>
          <span className={TAG}>{problem.lessonDay ? "배운 날 문제" : "복습 문제"}</span>
          {problem.status !== "REVIEWED" && <span className={TAG}>{problem.status === "HIDDEN" ? "숨긴 문제" : "검수 전"}</span>}
          <span className={TAG}>난이도 {problem.difficulty}</span>
          <span className={TAG}>{problem.concept}</span>
          {problem.versionNo > 1 && <span className={TAG}>{problem.versionNo}번째 버전</span>}
        </p>
        <details className="mt-1">
          <summary className="cursor-pointer text-[12px] font-medium text-accent-ink">보기, 정답, 해설 보기</summary>
          <dl className="mt-2 grid grid-cols-[80px_1fr] gap-x-3 gap-y-2 rounded-2xl bg-surface px-4 py-3 text-[13px] leading-relaxed">
            {problem.code && (
              <Field name="코드">
                <pre className="overflow-x-auto font-mono text-[12px] leading-relaxed">{problem.code}</pre>
              </Field>
            )}
            {problem.choices && (
              <Field name="보기">
                <Lines lines={problem.choices.map((c, i) => `${i + 1}. ${c}`)} />
              </Field>
            )}
            <Field name="정답">{problem.answer ? describeAnswer(problem.type, problem.answer, problem.choices) : "없어요"}</Field>
            <Field name="해설">
              <span className="whitespace-pre-wrap">{problem.explanation ?? "없어요"}</span>
            </Field>
            <Field name="근거">
              {problem.sourceUrl ? (
                <a href={problem.sourceUrl} target="_blank" rel="noreferrer" className="break-all text-accent-ink underline">
                  {problem.sourceUrl}
                </a>
              ) : (
                "없어요"
              )}
            </Field>
            {problem.checklist && (
              <Field name="체크 항목">
                <Lines lines={problem.checklist} />
              </Field>
            )}
          </dl>
        </details>
      </div>
      {gradable && (
        <Link href={contentHref(problem.key, "problem")} className={`shrink-0 ${PILL}`}>
          풀어 보기
        </Link>
      )}
    </li>
  );
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-soft">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Lines({ lines, mono = false }: { lines: string[]; mono?: boolean }) {
  return (
    <ul className={`flex flex-col gap-1 ${mono ? "font-mono text-[12px]" : ""}`}>
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}

/** 학습자가 보는 화면을 그대로 연다. 답은 기록하지 않는 관리자 API로 간다 */
function Preview({
  lessons,
  found,
  kind,
  onClose,
}: {
  lessons: AdminLesson[];
  found: ContentFound;
  kind: PreviewKind;
  onClose: () => void;
}) {
  const answerKey = useCallback(
    (coreQuestionId: number) => {
      for (const lesson of lessons) {
        const core = lesson.coreQuestions.find((c) => c.id === coreQuestionId);
        if (core?.points) return { points: core.points, modelAnswer: core.answer ?? "" };
      }
      return null;
    },
    [lessons],
  );
  const { lesson, core, problem } = found;
  const topBar = <SessionTopBar title="미리보기, 기록하지 않아요" current={1} total={1} onClose={onClose} />;
  const flow = { topBar, nextLabel: "목록으로 돌아가기", onAnswered: () => {}, onNext: onClose };
  const item = core && { coreQuestionId: core.id, text: core.text, lessonKey: lesson.slug, lessonTitle: lesson.title, anchor: core.anchor };
  const blanks = core ? blankPoints({ blanks: core.blanks }) : null;

  let screen: ReactNode = null;
  if (kind === "problem" && problem) {
    screen = <QuestionFlow question={problem} context={`${lesson.title}, 문제 ${problem.key.slice(problem.key.lastIndexOf("/") + 1)}`} mode="REVIEW" {...flow} />;
  } else if (kind === "blank" && item && blanks) {
    screen = <BlankReview item={item} points={blanks} free={freeHints(false)} context={`${lesson.title}, 빈칸 채우기`} {...flow} />;
  } else if (kind === "explain" && item && core?.points) {
    screen = <ExplainFlow item={item} practice context={`${lesson.title}, 말로 답하기`} {...flow} />;
  } else if (kind === "card" && core?.points) {
    screen = <CardPreview lesson={lesson} core={core} topBar={topBar} onClose={onClose} />;
  }
  if (!screen) {
    return (
      <main className="app-frame">
        {topBar}
        <p className="px-6 pt-8 text-[15px] leading-relaxed text-muted">이 방식으로는 열 수 없는 콘텐츠예요.</p>
        <BottomActions>
          <PrimaryButton onClick={onClose}>목록으로 돌아가기</PrimaryButton>
        </BottomActions>
      </main>
    );
  }
  return <PreviewSolve answerKey={answerKey}>{screen}</PreviewSolve>;
}

/** 카드 복습의 카드 한 장: 앞면은 질문, 뒷면은 빈칸 문장의 줄(없으면 포인트)과 모범 답. 넘기기와 표시는 없다 */
function CardPreview({
  lesson,
  core,
  topBar,
  onClose,
}: {
  lesson: AdminLesson;
  core: AdminCoreQuestion;
  topBar: ReactNode;
  onClose: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const lines = recallLines({ blanks: core.blanks }) ?? core.points ?? [];
  return (
    <main className="app-frame">
      {topBar}
      <div className="fade-up px-6 pt-8 pb-4">
        <div className="text-[13px] text-muted">
          {lesson.unit}, {lesson.title}, 카드
        </div>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? "카드의 뒷면. 누르면 앞면으로" : "카드의 앞면. 누르면 뒷면으로"}
          className="card mt-4 flex min-h-[320px] w-full flex-col px-5 py-6 text-left"
        >
          {flipped ? (
            <>
              <p className="text-[17px] leading-snug font-semibold tracking-[-0.3px] text-ink-2">{core.text}</p>
              <ul className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
                {lines.map((line) => (
                  <li key={line} className="flex gap-2.5 text-[16px] leading-relaxed font-semibold">
                    <span className="mt-[10px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    <span>
                      <Inline text={line} />
                    </span>
                  </li>
                ))}
              </ul>
              {core.answer && (
                <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-[15px] leading-relaxed">
                  <Inline text={core.answer} />
                </p>
              )}
            </>
          ) : (
            <span className="my-auto py-6 text-[22px] leading-[1.42] font-semibold tracking-[-0.5px]">{core.text}</span>
          )}
        </button>
      </div>
      <BottomActions>
        <PrimaryButton onClick={() => setFlipped((f) => !f)}>{flipped ? "앞면 보기" : "뒤집기"}</PrimaryButton>
        <TextButton onClick={onClose}>목록으로 돌아가기</TextButton>
      </BottomActions>
    </main>
  );
}

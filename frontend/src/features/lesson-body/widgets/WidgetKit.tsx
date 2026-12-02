"use client";

import { useState, type ReactNode } from "react";
import type {
  DuoCell,
  Gantt,
  KV,
  LogEntry,
  Phase,
  Scene,
  SideScene,
  StepData,
  TimelineEvent,
  WidgetConfig,
} from "@/lib/lessonData";

/*
 * 자료 파일만으로 만드는 공통 위젯 (dev-lessons docs/lesson-data-format.md "위젯"). dev-lessons의 WidgetKit.astro를 옮겼다.
 *
 *   classify  상황 분류하기: 상황마다 어느 것에 해당하는지 고른다
 *   toggle    켜고 끄며 비교하기: 하나를 고르면 그 경우의 장면을 보여 준다. run이 있으면 실행 버튼을 눌러야 보인다
 *   steps     한 단계씩 실행하기: 버튼을 누를 때마다 다음 장면으로 넘어간다
 *   compare   두 칸 비교: toggle처럼 고르고, 칸 둘의 항목은 그대로 둔 채 강조할 항목만 바꾼다
 *   timeline  타임라인: steps처럼 넘기고, 두 쪽이 주고받는 것을 차례로 쌓는다
 *
 * 장면은 duo, phases, log, gantt, sides, timeline, verdict로 이루어지고, 무엇을 어떤 순서로 놓을지는 layout이 정한다.
 */

export function CommonWidget({ cfg }: { cfg: WidgetConfig }) {
  if (cfg.kind === "classify") return <Classify cfg={cfg} />;
  if (cfg.kind === "toggle" || cfg.kind === "compare") return <Toggle cfg={cfg} />;
  return <Steps cfg={cfg} />;
}

/* ---------- 조각 ---------- */

/** 글 안의 [[강조]]를 형광펜으로 */
function Marked({ text }: { text: string }) {
  return (
    <>
      {text.split(/\[\[(.+?)\]\]/).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="hl">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function KVLine({ row }: { row: KV }) {
  return (
    <div className="kv">
      <span>{row.k}</span>
      <b className={row.mark}>{row.v}</b>
    </div>
  );
}

/** 로그. 번호는 1부터 세고, note는 번호 없이 회색 한 줄이다 */
export function Log({ entries, className = "log", live = false }: { entries: LogEntry[]; className?: string; live?: boolean }) {
  let n = 0;
  return (
    <div className={className} aria-live={live ? "polite" : undefined}>
      {entries.map((e, i) =>
        typeof e === "object" ? (
          <div key={i} className="row note">
            {e.note}
          </div>
        ) : (
          <div key={i} className="row">
            <span className="n">{++n}</span>
            <span>{e}</span>
          </div>
        ),
      )}
    </div>
  );
}

function Duo({ cells }: { cells: DuoCell[] }) {
  return (
    <div className="duo">
      {cells.map((c, i) => (
        <div key={i} className={`cell${c.state ? ` ${c.state}` : ""}`}>
          <span className="label">{c.label}</span>
          {c.text !== undefined ? (
            <div>
              <span className="muted">{c.text}</span>
            </div>
          ) : c.rows && c.rows.length === 1 ? (
            <KVLine row={c.rows[0]} />
          ) : (
            <div>
              {(c.rows ?? []).map((r, j) => (
                <KVLine key={j} row={r} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** 칸과 항목은 cfg.sides에 정해져 있다. 장면은 칸마다 강조할 항목(marks), 새로 생긴 항목(add), 아래 결과(result)만 준다 */
function Sides({ cfg, sides }: { cfg: WidgetConfig; sides?: (SideScene | null)[] }) {
  return (
    <div className="duo sides">
      {(cfg.sides ?? []).map((base, i) => {
        const now = sides?.[i] ?? {};
        const marks = new Map((now.marks ?? []).map((m) => [m.name, m]));
        const items = [
          ...base.items.map((it) => ({ it, m: marks.get(it.name), added: false })),
          ...(now.add ?? []).map((it) => ({ it, m: it, added: true })),
        ];
        return (
          <div key={i} className="cell">
            <span className="label">{base.label}</span>
            <ul className="side-items">
              {items.map(({ it, m, added }, j) => (
                <li key={j} className={`${m ? (m.mark ?? "changed") : ""}${added ? " added" : ""}`}>
                  <span className="name">{it.name}</span>
                  {m?.tag && <b className="tag">{m.tag}</b>}
                  {it.note && <span className="note">{it.note}</span>}
                </li>
              ))}
            </ul>
            {now.result && (
              <div className="side-result">
                {now.result.map((r, j) => (
                  <KVLine key={j} row={r} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Phases({ phases }: { phases: Phase[] }) {
  return (
    <div className="phases">
      {phases.map((p, i) => (
        <div key={i} className="phase">
          <h4>
            {p.title} <span>{p.count}</span>
          </h4>
          <Log entries={p.log} />
        </div>
      ))}
    </div>
  );
}

function GanttChart({ g }: { g: Gantt }) {
  const scale = 100 / g.total;
  return (
    <div className="gantt" aria-hidden="true">
      {g.rows.map((r, i) => (
        <div key={i} className="g-row">
          <span>{r.label}</span>
          <div className="g-track">
            {r.bars.map((b, j) => (
              <span
                key={j}
                className={`g-${b.kind}`}
                style={{ left: `${b.from * scale}%`, width: `${Math.max((b.to - b.from) * scale, 1.5)}%` }}
              />
            ))}
          </div>
        </div>
      ))}
      <div className="g-axis">
        {g.axis.map((a, i) => (
          <span key={i}>{a}</span>
        ))}
      </div>
    </div>
  );
}

/** 주고받은 것을 차례로 쌓는다. dir: right는 왼쪽에서 오른쪽으로, left는 오른쪽에서 왼쪽으로 간다 */
function Timeline({ lanes, events }: { lanes: string[]; events: TimelineEvent[] }) {
  return (
    <div className="timeline">
      <div className="tl-lanes">
        {lanes.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="tl-events" aria-live="polite">
        {events.length === 0 && <p className="tl-empty">아직 오간 것이 없어요.</p>}
        {events.map((ev, i) => {
          const left = ev.dir === "left";
          return (
            <div key={i} className={`tl-ev ${i === events.length - 1 ? "now " : ""}${left ? "left" : "right"}`}>
              <div className="tl-top">
                <span className="n">{i + 1}</span>
                <b>{ev.title}</b>
                <span className="tl-dir">
                  {lanes[0]}
                  {left ? " ← " : " → "}
                  {lanes[1]}
                </span>
              </div>
              {ev.text && (
                <pre className="wrap">
                  <Marked text={ev.text.replace(/\n$/, "")} />
                </pre>
              )}
              {ev.note && <p className="tl-note">{ev.note}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 고르는 칸. 고른 버튼만 aria-pressed="true" */
export function Segmented({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 지금 보여 줄 것 */
interface View {
  scene: Scene;
  /** steps에서 쌓인 로그와 주고받은 것 */
  log?: LogEntry[];
  events?: TimelineEvent[];
}

/** layout에 적힌 순서대로 자리를 놓고 장면으로 채운다 */
function Layout({
  cfg,
  view,
  selector,
  buttons,
}: {
  cfg: WidgetConfig;
  view: View;
  selector?: ReactNode;
  buttons?: ReactNode;
}) {
  const { scene } = view;
  const log = view.log ?? (Array.isArray(scene.log) ? scene.log : []);
  return (
    <>
      {(cfg.layout ?? []).map((key) => {
        switch (key) {
          case "selector":
            return (
              <div key={key} className="field">
                <span className="label">{cfg.selector?.label}</span>
                {selector}
              </div>
            );
          case "buttons":
            return (
              <div key={key} className="btn-row">
                {buttons}
              </div>
            );
          case "duo":
            return scene.duo ? <Duo key={key} cells={scene.duo} /> : <div key={key} className="duo" />;
          case "phases":
            return scene.phases ? <Phases key={key} phases={scene.phases} /> : <div key={key} className="phases" />;
          case "log":
            return <Log key={key} entries={log} live />;
          case "sides":
            return <Sides key={key} cfg={cfg} sides={scene.sides} />;
          case "timeline":
            return <Timeline key={key} lanes={cfg.lanes ?? []} events={view.events ?? []} />;
          case "gantt":
            return scene.gantt ? <GanttChart key={key} g={scene.gantt} /> : <div key={key} className="gantt" />;
          case "legend":
            return (
              <div key={key} className="legend">
                {(cfg.legend ?? []).map((item) => (
                  <span key={item.label}>
                    <i className={`sw ${item.kind}`} />
                    {item.label}
                  </span>
                ))}
              </div>
            );
          case "verdict":
            return scene.verdict ? (
              <p key={key} className="verdict" aria-live="polite">
                {scene.verdict}
              </p>
            ) : null;
          default:
            return null;
        }
      })}
    </>
  );
}

/* ---------- 종류 ---------- */

/** 상황 분류하기 */
function Classify({ cfg }: { cfg: WidgetConfig }) {
  const categories = cfg.categories ?? [];
  const [picked, setPicked] = useState<Record<number, number>>({});
  return (
    <>
      {(cfg.items ?? []).map((item, n) => {
        const p = picked[n];
        const right = p !== undefined && p + 1 === item.answer;
        return (
          <div key={n} className="classify-row">
            <p>{item.text}</p>
            <div className="choice-row">
              {categories.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  className="chip"
                  aria-pressed={p === i}
                  onClick={() => setPicked((s) => ({ ...s, [n]: i }))}
                >
                  {name}
                </button>
              ))}
            </div>
            {p !== undefined && (
              <div className={`feedback ${right ? "right" : "wrong"}`} role="status">
                {(right ? "맞아요. " : `정답은 "${categories[item.answer - 1]}"이에요. `) + item.explain}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

/** 켜고 끄며 비교하기, 두 칸 비교 */
function Toggle({ cfg }: { cfg: WidgetConfig }) {
  const scenes = cfg.scenes ?? {};
  const first = cfg.selector ? cfg.selector.options[0].value : Object.keys(scenes)[0];
  const [picked, setPicked] = useState(first);
  // run이 있으면 실행 버튼을 눌러야 고른 장면이 보인다. 그 전에는 처음 장면(initial)이다
  const [ran, setRan] = useState(!cfg.run);
  const shown = (ran ? scenes[picked] : cfg.initial) ?? {};
  // 장면이 적지 않은 조각은 처음 장면의 것을 그대로 둔다
  const scene: Scene = {
    ...shown,
    duo: shown.duo ?? cfg.initial?.duo,
    phases: shown.phases ?? cfg.initial?.phases,
    gantt: shown.gantt ?? cfg.initial?.gantt,
    log: shown.log ?? cfg.initial?.log,
  };

  const selector = cfg.selector && (
    <Segmented
      options={cfg.selector.options}
      value={picked}
      onChange={(v) => {
        setPicked(v);
        if (cfg.run) setRan(false);
      }}
    />
  );
  const buttons = cfg.run && (
    <>
      <button className="btn primary" type="button" disabled={!cfg.selector && ran} onClick={() => setRan(true)}>
        {cfg.run.label}
      </button>
      {/* 고를 것 없이 버튼 하나만 있으면, 누르기 전으로 돌아가는 버튼을 둔다 */}
      {!cfg.selector && (
        <button className="btn" type="button" onClick={() => setRan(false)}>
          처음으로
        </button>
      )}
    </>
  );
  return <Layout cfg={cfg} view={{ scene }} selector={selector} buttons={buttons} />;
}

/** 한 단계씩 실행하기, 타임라인 */
function Steps({ cfg }: { cfg: WidgetConfig }) {
  const scenarios = cfg.scenarios ?? {};
  const first = cfg.selector ? cfg.selector.options[0].value : Object.keys(scenarios)[0];
  const [scenario, setScenario] = useState(first);
  const [at, setAt] = useState(-1);
  const steps: StepData[] = scenarios[scenario] ?? [];
  const done = steps.slice(0, at + 1);
  const now = at >= 0 ? steps[at] : null;
  const scene: Scene = now
    ? {
        // 단계가 적지 않은 것은 처음 장면의 것을 그대로 둔다
        duo: now.duo ?? lastDefined(done.map((s) => s.duo)) ?? cfg.initial?.duo,
        phases: cfg.initial?.phases,
        gantt: cfg.initial?.gantt,
        sides: now.sides,
        verdict: now.verdict,
      }
    : (cfg.initial ?? {});
  const view: View = {
    scene,
    // 처음 장면의 로그 뒤에 단계마다 한 줄씩 덧붙인다. 번호는 이어서 센다
    log: [...(Array.isArray(cfg.initial?.log) ? cfg.initial.log : []), ...done.flatMap((s) => (s.log ? [s.log] : []))],
    events: done.flatMap((s) => (s.event ? [s.event] : [])),
  };
  const go = () => setAt((a) => Math.min(a + 1, steps.length - 1));
  const reset = () => setAt(-1);

  const buttons = (
    <>
      {cfg.buttons === "each" ? (
        steps.map((s, i) => (
          <button key={i} className="btn primary" type="button" disabled={i !== at + 1} onClick={go}>
            {s.label}
          </button>
        ))
      ) : (
        <button className="btn primary" type="button" disabled={at >= steps.length - 1} onClick={go}>
          다음 단계
        </button>
      )}
      <button className="btn" type="button" onClick={reset}>
        처음으로
      </button>
    </>
  );
  const selector = cfg.selector && (
    <Segmented
      options={cfg.selector.options}
      value={scenario}
      onChange={(v) => {
        setScenario(v);
        reset();
      }}
    />
  );
  return <Layout cfg={cfg} view={view} selector={selector} buttons={buttons} />;
}

function lastDefined<T>(xs: (T | undefined)[]): T | undefined {
  for (let i = xs.length - 1; i >= 0; i--) if (xs[i] !== undefined) return xs[i];
  return undefined;
}

"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Log, Segmented } from "./WidgetKit";

/*
 * 레슨 하나만 쓰는 위젯 (kind: custom). dev-lessons의 site/src/components/lesson-widgets/<레슨>/<이름>.astro를 옮겼다.
 * 공통 위젯으로 안 되는 이유는 각 레슨 자료 파일의 widget.why에 있다. 이름은 자료 파일의 widget.name과 같다.
 * 새 전용 위젯을 만들면 여기와 scripts/lessons.mjs의 CUSTOM에 함께 더한다.
 */
export const CUSTOM_WIDGETS: Record<string, () => ReactNode> = {
  "jpa-n-plus-1/LazyGrid": LazyGrid,
  "jpa-n-plus-1/QuerySim": QuerySim,
  "jpa-n-plus-1/PagingCut": PagingCut,
  "connection-pool/NewOrPooled": NewOrPooled,
  "connection-pool/BorrowReturn": BorrowReturn,
  "connection-pool/PoolSim": PoolSim,
  "tx-basics/Visibility": Visibility,
};

/** 슬라이더. 채워진 부분(--p)을 테마 색으로 칠한다 */
function Range({
  id,
  min,
  max,
  step,
  value,
  onChange,
}: {
  id: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <input
      type="range"
      id={id}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
    />
  );
}

/* ---------- jpa-n-plus-1 ---------- */

const LAZY_TEAMS = [
  { id: 1, name: "팀 A", members: ["김", "이", "박"] },
  { id: 2, name: "팀 B", members: ["최", "정"] },
  { id: 3, name: "팀 C", members: ["강", "조", "윤", "장"] },
];

/** 질문 1: 팀마다 멤버를 꺼내며 쿼리가 하나씩 늘어나는 것을 센다 */
function LazyGrid() {
  const [opened, setOpened] = useState<number[]>([]);
  const queries = 1 + opened.length;
  const log = ["select * from team", ...opened.map((id) => `select * from member where team_id = ${id}`)];
  return (
    <>
      <div className="lazy-grid">
        {LAZY_TEAMS.map((t) => {
          const got = opened.includes(t.id);
          return (
            <div key={t.id} className="team-card">
              <h4>{t.name}</h4>
              <div className={got ? "box filled" : "box"}>
                {got
                  ? `members: ${t.members.map((m) => `${m}○○`).join(", ")} (${t.members.length}명)`
                  : "members: 아직 가져오지 않음"}
              </div>
              <button className="btn" type="button" disabled={got} onClick={() => setOpened((o) => [...o, t.id])}>
                {got ? "가져왔어요" : "team.getMembers().size()"}
              </button>
            </div>
          );
        })}
      </div>
      <div className="count-line">
        <span className="label">지금까지 보낸 쿼리</span>
        <span className="mono" style={{ fontWeight: 500 }}>
          {queries}번
        </span>
      </div>
      <Log entries={log} live />
      {queries === LAZY_TEAMS.length + 1 && (
        <p className="verdict">
          팀 3개의 멤버를 모두 꺼냈더니 1 + 3 = 4번이에요. 팀이 10개였다면 1 + 10 = 11번이에요.
        </p>
      )}
      <div>
        <button className="btn" type="button" onClick={() => setOpened([])}>
          처음으로
        </button>
      </div>
    </>
  );
}

/** 질문 3: 팀 수와 방법을 바꿔 가며 쿼리 수를 비교한다 */
function QuerySim() {
  const [n, setN] = useState(10);
  const [fix, setFix] = useState("none");
  const [size, setSize] = useState(5);
  const log: string[] = [];
  let formula: string;
  let verdict: string;
  if (fix === "fetch") {
    log.push("select t.*, m.* from team t left join member m on m.team_id = t.id");
    formula = "= 1";
    verdict = "팀과 멤버를 한 번에 가져와요. 팀이 몇 개든 1번이에요.";
  } else if (fix === "batch") {
    log.push("select * from team");
    const chunks = Math.ceil(n / size);
    for (let c = 0; c < chunks; c++) {
      const ids: number[] = [];
      for (let i = c * size + 1; i <= Math.min(n, (c + 1) * size); i++) ids.push(i);
      log.push(`select * from member where team_id in (${ids.join(", ")})`);
    }
    formula = `= 1 + (${n} ÷ ${size}, 올림)`;
    verdict = `멤버를 ${size}팀씩 IN으로 묶어 ${chunks}번에 가져와요.`;
  } else {
    log.push("select * from team");
    for (let t = 1; t <= n; t++) log.push(`select * from member where team_id = ${t}`);
    formula = `= 1 + N(${n})`;
    verdict = "팀마다 멤버를 따로 조회해요. 팀 수만큼 쿼리가 늘어요.";
  }
  return (
    <div className="sim">
      <div className="controls">
        <div className="field">
          <div className="row-line">
            <label className="label" htmlFor="sim-n">
              팀 수 (N)
            </label>
            <span className="mono">{n}</span>
          </div>
          <Range id="sim-n" min={1} max={20} value={n} onChange={setN} />
        </div>
        <div className="field">
          <span className="label">방법</span>
          <Segmented
            options={[
              { value: "none", label: "아무것도 안 함" },
              { value: "fetch", label: "fetch join" },
              { value: "batch", label: "배치 페치" },
            ]}
            value={fix}
            onChange={setFix}
          />
        </div>
        {fix === "batch" && (
          <div className="field">
            <span className="label">배치 크기</span>
            <Segmented
              options={[3, 5, 10, 100].map((v) => ({ value: String(v), label: String(v) }))}
              value={String(size)}
              onChange={(v) => setSize(Number(v))}
            />
          </div>
        )}
      </div>
      <div className="result">
        <div className="count-line">
          <span className={fix === "none" ? "big" : "big good"}>{log.length}</span>
          <span className="formula">{formula}</span>
        </div>
        <div className="lane" aria-hidden="true">
          {log.map((_, k) => (
            <span key={k} className={k === 0 ? "tick first" : "tick"} />
          ))}
        </div>
        <p className="verdict" aria-live="polite">
          {verdict}
        </p>
        <Log entries={log} />
      </div>
    </div>
  );
}

const PAGING = [
  { team: "팀 A", c: "var(--team-a)", members: ["김○○", "이○○", "박○○"] },
  { team: "팀 B", c: "var(--team-b)", members: ["최○○", "정○○"] },
  { team: "팀 C", c: "var(--team-c)", members: ["강○○", "조○○", "윤○○", "장○○"] },
  { team: "팀 D", c: "var(--team-d)", members: ["임○○"] },
];

/** 질문 4: join 결과를 행 기준으로 잘라 본다 */
function PagingCut() {
  const [lim, setLim] = useState(2);
  const rows = PAGING.flatMap((t) => t.members.map((m) => ({ ...t, member: m })));
  const got: Record<string, number> = {};
  rows.slice(0, lim).forEach((r) => (got[r.team] = (got[r.team] ?? 0) + 1));
  const received = PAGING.filter((t) => got[t.team]);
  const cutAny = received.some((t) => got[t.team] !== t.members.length);
  const ok = received.length === 2 && !cutAny;
  return (
    <>
      <div className="field">
        <div className="row-line">
          <label className="label" htmlFor="pg-limit">
            DB에서 행 기준으로 자르기 (LIMIT)
          </label>
          <span className="mono">{lim}행</span>
        </div>
        <Range id="pg-limit" min={1} max={10} value={lim} onChange={setLim} />
      </div>
      <div className="sim">
        <div className="rows" aria-label="team join member 결과 행">
          <div className="r" style={{ "--c": "transparent" } as CSSProperties}>
            <span className="muted">행</span>
            <span className="muted">team</span>
            <span className="muted">member</span>
          </div>
          {rows.map((r, i) => (
            <RowWithLimit key={i} index={i + 1} lim={lim} color={r.c} team={r.team} member={r.member} />
          ))}
        </div>
        <div className="page-out" aria-live="polite">
          <span className="label">원한 것: 팀 2개와 그 멤버 전부</span>
          <span className="label">받은 것</span>
          {received.map((t) => {
            const full = got[t.team] === t.members.length;
            return (
              <div key={t.team}>
                {t.team}: 멤버 {got[t.team]}명
                {!full && <span className="bad"> (실제 {t.members.length}명인데 잘림)</span>}
              </div>
            );
          })}
          <p className="muted" style={{ marginTop: 6 }}>
            {ok
              ? "원하는 결과가 나왔어요. 하지만 팀 A가 3명, 팀 B가 2명이라는 걸 미리 알아야만 고를 수 있는 숫자예요."
              : `팀 ${received.length}개를 받았${cutAny ? "고 멤버 목록이 잘렸어요." : "어요."} 원한 결과가 아니에요.`}
          </p>
        </div>
      </div>
    </>
  );
}

function RowWithLimit({
  index,
  lim,
  color,
  team,
  member,
}: {
  index: number;
  lim: number;
  color: string;
  team: string;
  member: string;
}) {
  return (
    <>
      {index === lim + 1 && (
        <div className="limit">
          <span>LIMIT {lim}</span>
        </div>
      )}
      <div className={index > lim ? "r cut" : "r"} style={{ "--c": color } as CSSProperties}>
        <span>{index}</span>
        <span>{team}</span>
        <span>{member}</span>
      </div>
    </>
  );
}

/* ---------- connection-pool ---------- */

/** 질문 1: 요청마다 새로 연결할 때와 풀에서 빌릴 때 새로 만든 연결 수를 센다 */
function NewOrPooled() {
  const [mode, setMode] = useState("raw");
  const [req, setReq] = useState(0);
  const raw = mode === "raw";
  const made = raw ? req : 0;
  const steps = raw
    ? ["DB 서버에 접속", "아이디와 비밀번호로 인증", "DB 서버가 프로세스를 띄움", "SQL 실행", "연결 끊기"]
    : ["풀에서 연결 빌리기", "SQL 실행", "풀에 연결 반납"];
  const log = Array.from({ length: req }, (_, i) => steps.map((s) => `요청 ${i + 1}: ${s}`)).flat();
  return (
    <>
      <div className="field">
        <span className="label">방식</span>
        <Segmented
          options={[
            { value: "raw", label: "요청마다 새로 연결" },
            { value: "pool", label: "풀에서 빌리기" },
          ]}
          value={mode}
          onChange={(v) => {
            setMode(v);
            setReq(0);
          }}
        />
      </div>
      <div className="btn-row">
        <button className="btn primary" type="button" onClick={() => setReq((r) => r + 1)}>
          요청 하나 처리하기
        </button>
        <button className="btn" type="button" onClick={() => setReq(0)}>
          처음으로
        </button>
      </div>
      <div className="duo">
        <div className="cell">
          <span className="label">처리한 요청</span>
          <div className="kv">
            <span>요청 수</span>
            <b>{req}</b>
          </div>
        </div>
        <div className="cell">
          <span className="label">새로 만든 연결</span>
          <div className="kv">
            <span>접속, 인증, 준비</span>
            <b className={made ? "bad" : ""}>{made}</b>
          </div>
        </div>
      </div>
      <Log entries={log} live />
      {req >= 3 && (
        <p className="verdict">
          {raw
            ? `요청 ${req}개를 처리하려고 연결을 ${made}번 새로 만들었어요. SQL 한 번마다 접속, 인증, 준비가 따라붙어요.`
            : `요청 ${req}개를 처리하는 동안 새로 만든 연결은 0개예요. 미리 만들어 둔 연결을 빌려 썼어요.`}
        </p>
      )}
    </>
  );
}

interface Conn {
  id: number;
  pid: number;
  busy: boolean;
  returned: boolean;
}
const FRESH_CONNS: Conn[] = [
  { id: 1, pid: 4101, busy: false, returned: false },
  { id: 2, pid: 4102, busy: false, returned: false },
];

/** 질문 2: 연결 2개짜리 풀에서 빌리고 반납하기를 반복한다. 서버 프로세스 번호는 예시 값 */
function BorrowReturn() {
  const [conns, setConns] = useState(FRESH_CONNS);
  const [log, setLog] = useState<string[]>([]);
  const [reused, setReused] = useState(false);
  const free = conns.filter((c) => !c.busy).length;
  const borrow = () => {
    const c = conns.find((x) => !x.busy);
    if (!c) return;
    if (c.returned) setReused(true);
    setConns(conns.map((x) => (x.id === c.id ? { ...x, busy: true } : x)));
    setLog((l) => [
      ...l,
      `getConnection()  → 연결 ${c.id} (서버 프로세스 ${c.pid})${c.returned ? ", 반납했던 연결을 다시 씀" : ""}`,
    ]);
  };
  const giveBack = (c: Conn) => {
    setConns(conns.map((x) => (x.id === c.id ? { ...x, busy: false, returned: true } : x)));
    setLog((l) => [...l, `close()  → 연결 ${c.id} 반납 (끊지 않고 풀로 돌아감)`]);
  };
  const reset = () => {
    setConns(FRESH_CONNS);
    setLog([]);
    setReused(false);
  };
  const msg = reused
    ? "반납했던 연결을 다시 빌렸어요. 서버 프로세스 번호가 그대로예요. 새로 만든 연결이 아니에요."
    : free === 0
      ? "연결 2개를 모두 빌려줬어요. 하나를 반납해야 다시 빌릴 수 있어요."
      : null;
  return (
    <>
      <div className="slots">
        {conns.map((c) => (
          <div key={c.id} className={c.busy ? "slot busy" : "slot"}>
            <span className="who">
              연결 {c.id} (서버 프로세스 {c.pid})
            </span>
            <span className="state">{c.busy ? "빌려준 상태" : "풀에서 대기 중"}</span>
            {c.busy && (
              <div>
                <button className="btn" type="button" onClick={() => giveBack(c)}>
                  반납 close()
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="btn-row">
        <button className="btn primary" type="button" disabled={free === 0} onClick={borrow}>
          빌리기 getConnection()
        </button>
        <button className="btn" type="button" onClick={reset}>
          처음으로
        </button>
      </div>
      <div className="count-line">
        <span className="label">DB 서버에 열려 있는 연결</span>
        <span className="mono" style={{ fontWeight: 500 }}>
          2개 그대로
        </span>
      </div>
      <Log entries={log} live />
      {msg && <p className="verdict">{msg}</p>}
    </>
  );
}

/** 요청은 100ms 간격으로 도착하고, 가장 먼저 비는 연결을 기다린다 */
export function simulatePool(pool: number, n: number, hold: number, timeout: number) {
  const free = Array.from({ length: pool }, () => 0);
  const rows: { arrive: number; wait: number; hold: number; fail: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const arrive = i * 100;
    let k = 0;
    for (let j = 1; j < pool; j++) if (free[j] < free[k]) k = j;
    const start = Math.max(arrive, free[k]);
    const wait = start - arrive;
    if (wait > timeout) {
      rows.push({ arrive, wait: timeout, hold: 0, fail: true });
      continue;
    }
    free[k] = start + hold;
    rows.push({ arrive, wait, hold, fail: false });
  }
  return rows;
}

/** 질문 3: 풀 크기와 기다리는 시간을 바꿔 가며 누가 기다리고 누가 실패하는지 본다 */
function PoolSim() {
  const [pool, setPool] = useState(2);
  const [n, setN] = useState(3);
  const [hold, setHold] = useState(1000);
  const [timeout, setTimeoutMs] = useState(500);
  const rows = simulatePool(pool, n, hold, timeout);
  const end = Math.max(...rows.map((r) => r.arrive + r.wait + (r.fail ? 0 : r.hold)));
  const scale = 100 / Math.max(end, 1);
  const failed = rows.filter((r) => r.fail).length;
  const waited = rows.filter((r) => !r.fail && r.wait > 0);
  const maxWait = Math.max(0, ...waited.map((r) => r.wait));
  const sliders: [string, string, number, (v: number) => void, number, number, number?][] = [
    ["풀 크기", `${pool}개`, pool, setPool, 1, 6],
    ["요청 수", `${n}개`, n, setN, 2, 10],
    ["요청 하나가 연결을 쓰는 시간", `${hold}ms`, hold, setHold, 200, 2000, 100],
    ["기다리는 최대 시간", `${timeout}ms`, timeout, setTimeoutMs, 100, 2000, 100],
  ];
  return (
    <>
      <div className="sliders">
        {sliders.map(([label, shown, value, set, min, max, step], i) => (
          <label key={label}>
            <span>
              {label} <b>{shown}</b>
            </span>
            <Range id={`pool-sim-${i}`} min={min} max={max} step={step} value={value} onChange={set} />
          </label>
        ))}
      </div>
      <div className="legend">
        <span>
          <i className="sw wait" />
          기다림
        </span>
        <span>
          <i className="sw hold" />
          연결 사용
        </span>
        <span>
          <i className="sw fail" />
          실패
        </span>
      </div>
      <div className="gantt" aria-hidden="true">
        {rows.map((r, i) => (
          <div key={i} className="g-row">
            <span>요청 {i + 1}</span>
            <div className="g-track">
              <span className="g-wait" style={{ left: `${r.arrive * scale}%`, width: `${r.wait * scale}%` }} />
              <span
                className={r.fail ? "g-fail" : "g-hold"}
                style={{ left: `${(r.arrive + r.wait) * scale}%`, width: r.fail ? "2%" : `${r.hold * scale}%` }}
              />
            </div>
          </div>
        ))}
        <div className="g-axis">
          <span>0ms</span>
          <span>{Math.round(end / 2)}ms</span>
          <span>{end}ms</span>
        </div>
      </div>
      <p className="verdict" aria-live="polite">
        {failed
          ? `요청 ${n}개 가운데 ${failed}개가 ${timeout}ms를 기다려도 연결을 받지 못해 실패했어요.`
          : waited.length
            ? `모두 연결을 받았어요. ${waited.length}개는 기다렸다가 반납된 연결을 받았고, 가장 오래 기다린 시간은 ${maxWait}ms예요.`
            : "풀이 넉넉해서 아무도 기다리지 않았어요."}
      </p>
    </>
  );
}

/* ---------- tx-basics ---------- */

/** 질문 3: 연결 A의 커밋 전 변경이 연결 B에 보이는지 본다 */
function Visibility() {
  const [committed, setCommitted] = useState(50);
  const [pending, setPending] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const open = pending !== null;
  const add = (...lines: string[]) => setLog((l) => [...l, ...lines]);
  return (
    <>
      <div className="duo">
        <div className={open ? "cell active" : "cell"}>
          <span className="label">연결 A가 읽는 kim의 잔액</span>
          <div className="kv">
            <span>{open ? "트랜잭션 진행 중 (커밋 전)" : "트랜잭션 없음"}</span>
            <b className={open ? "changed" : ""}>{open ? pending : committed}</b>
          </div>
        </div>
        <div className="cell">
          <span className="label">연결 B가 읽는 kim의 잔액</span>
          <div className="kv">
            <span>확정된 값</span>
            <b>{committed}</b>
          </div>
        </div>
      </div>
      <div className="btn-row">
        <button
          className="btn primary"
          type="button"
          disabled={open || committed === 999}
          onClick={() => {
            setPending(999);
            add(
              "연결 A: begin; update ... balance = 999  (커밋 전)",
              `연결 B: select balance  → ${committed}  (A의 변경이 보이지 않아요)`,
            );
          }}
        >
          A: BEGIN 후 잔액을 999로
        </button>
        <button
          className="btn"
          type="button"
          disabled={!open}
          onClick={() => {
            setCommitted(pending ?? committed);
            setPending(null);
            add("연결 A: commit", `연결 B: select balance  → ${pending}  (커밋한 순간부터 보여요)`);
          }}
        >
          A: COMMIT
        </button>
        <button
          className="btn"
          type="button"
          disabled={!open}
          onClick={() => {
            setPending(null);
            add("연결 A: rollback", `연결 B: select balance  → ${committed}  (999는 끝까지 보이지 않았어요)`);
          }}
        >
          A: ROLLBACK
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => {
            setCommitted(50);
            setPending(null);
            setLog([]);
          }}
        >
          처음으로
        </button>
      </div>
      <Log entries={log} className="log conn-log" live />
    </>
  );
}

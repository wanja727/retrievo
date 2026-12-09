import type { CSSProperties } from "react";
import type { FigureData, FigureNode } from "@/lib/lessonData";
import { inline } from "@/lib/lessonText";

/*
 * 그림 블록 (dev-lessons docs/lesson-data-format.md "그림"). 자료로 적은 그림을 HTML로 그린다.
 * 그림 파일(SVG)이 아니라 HTML이다: 글자가 본문과 같은 글꼴로 나오고, 좁은 화면에서 줄이 바뀌며, 검색과 화면 낭독기가 읽는다.
 *
 * 종류는 넷이다. 구조에 맞는 것을 고른다.
 *   flow      상자를 화살표로 이은 흐름. 순서가 있는 목록(ol)이라 화면 낭독기는 "5개 가운데 2번째"로 읽는다
 *   layers    바깥이 안을 감싸는 겹. 요청이 바깥에서 안으로 들어갔다가 다시 나오는 구조
 *   sequence  참여자들이 차례로 주고받는 것. 누가 누구를 부르는지가 중요할 때
 *   tree      아래로 갈라지는 구조
 * 화살표와 선은 장식이라 화면 낭독기가 읽지 않는다. 주고받기 그림은 "누가 누구에게"를 숨긴 글로 따로 읽어 준다.
 */

type Links = Record<string, string>;
type Mark = string[] | undefined;

const isOn = (mark: Mark, key?: string) => mark !== undefined && key !== undefined && mark.includes(key);

function Head({ node, links }: { node: { title: string; tag?: string }; links: Links }) {
  return (
    <p className="fig-head">
      <strong className="fig-title" dangerouslySetInnerHTML={{ __html: inline(node.title, links) }} />
      {node.tag && <span className="fig-tag">{node.tag}</span>}
    </p>
  );
}

/** 상자의 글: 제목, 설명, 코드 글꼴의 줄들 */
function Content({ node, links }: { node: FigureNode; links: Links }) {
  return (
    <>
      <Head node={node} links={links} />
      {node.text && <p className="fig-text" dangerouslySetInnerHTML={{ __html: inline(node.text, links) }} />}
      {node.rows && (
        <ul className="fig-rows">
          {node.rows.map((row, i) => (
            <li key={i}>{row}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function Box({ node, links, mark }: { node: FigureNode; links: Links; mark: Mark }) {
  return (
    <div className={`fig-box${isOn(mark, node.key) ? " on" : ""}`}>
      <Content node={node} links={links} />
      {node.inside && (
        <div className="fig-inside">
          {node.inside.map((inner, i) => (
            <Box key={i} node={inner} links={links} mark={mark} />
          ))}
        </div>
      )}
    </div>
  );
}

function Flow({ nodes, links, mark }: { nodes: FigureNode[]; links: Links; mark: Mark }) {
  return (
    <ol className="fig-flow">
      {nodes.map((node, i) => (
        <li key={i} className="fig-node">
          <Box node={node} links={links} mark={mark} />
          {i < nodes.length - 1 && (
            <div className="fig-arrow">
              <span className="fig-line" aria-hidden="true" />
              {node.arrow && <span className="fig-arrow-label">{node.arrow}</span>}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

/** 겹: 첫 상자가 가장 바깥이고, 다음 상자가 그 안에 들어간다 */
function Layers({ nodes, links, mark, depth = 0 }: { nodes: FigureNode[]; links: Links; mark: Mark; depth?: number }) {
  const [outer, ...rest] = nodes;
  // 겹마다 바탕을 번갈아 칠해 경계가 보이게 한다
  return (
    <div className={`fig-box fig-layer${depth % 2 === 1 ? " alt" : ""}${isOn(mark, outer.key) ? " on" : ""}`}>
      <Content node={outer} links={links} />
      {rest.length > 0 && <Layers nodes={rest} links={links} mark={mark} depth={depth + 1} />}
    </div>
  );
}

function Tree({ nodes, links, mark, root }: { nodes: FigureNode[]; links: Links; mark: Mark; root?: boolean }) {
  return (
    <ul className={root ? "fig-tree" : "fig-branch"}>
      {nodes.map((node, i) => (
        <li key={i}>
          <div className={`fig-box${isOn(mark, node.key) ? " on" : ""}`}>
            <Content node={node} links={links} />
          </div>
          {node.children && node.children.length > 0 && <Tree nodes={node.children} links={links} mark={mark} />}
        </li>
      ))}
    </ul>
  );
}

function Sequence({ figure, links, mark, only }: { figure: FigureData; links: Links; mark: Mark; only?: string[] }) {
  const lanes = figure.lanes ?? [];
  // 번호는 일부만 보여 줄 때도 전체 그림에서의 번호를 그대로 쓴다
  const steps = (figure.steps ?? [])
    .map((step, i) => ({ ...step, n: i + 1 }))
    .filter((s) => !only || (s.key !== undefined && only.includes(s.key)));
  const index = (key: string) => lanes.findIndex((l) => l.key === key);
  const title = (key: string) => lanes[index(key)]?.title ?? key;
  const cols = { "--lanes": lanes.length } as CSSProperties;
  return (
    <div className={`fig-seq${lanes.length >= 4 ? " fig-seq-tight" : ""}`} style={cols}>
      <div className="fig-seq-lanes">
        {lanes.map((lane) => (
          <div key={lane.key} className={`fig-seq-lane${isOn(mark, lane.key) ? " on" : ""}`}>
            <strong dangerouslySetInnerHTML={{ __html: inline(lane.title, links) }} />
            {lane.tag && <span className="fig-seq-lane-tag">{lane.tag}</span>}
          </div>
        ))}
      </div>
      <div className="fig-seq-body">
        <div className="fig-seq-lifes" aria-hidden="true">
          {lanes.map((lane) => (
            <span key={lane.key} />
          ))}
        </div>
        <ol className="fig-seq-steps">
          {steps.map((step, i) => {
            const from = index(step.from);
            const to = index(step.to);
            const self = from === to;
            const span = Math.abs(to - from) + 1;
            // 글은 줄 전체 폭을 쓰되, 화살표의 가운데(0~1)에 맞춰 놓는다. 좁은 화면에서 글이 화살표 폭에 갇히지 않는다
            const at = (from + to + 1) / 2 / lanes.length;
            const vars = { "--at": at, "--span": span } as CSSProperties;
            const number = <span className="fig-seq-n">{step.n}</span>;
            const note = step.note && <span className="fig-seq-note" dangerouslySetInnerHTML={{ __html: inline(step.note, links) }} />;
            return (
              <li key={i} className={`fig-seq-step${isOn(mark, step.key) ? " on" : ""}`} style={vars}>
                {self ? (
                  <span className="fig-seq-self">
                    <span className="fig-sr">{title(step.from)}: </span>
                    {number}
                    <span dangerouslySetInnerHTML={{ __html: inline(step.text, links) }} />
                  </span>
                ) : (
                  <>
                    <span className="fig-seq-label">
                      <span className="fig-sr">
                        {title(step.from)}에서 {title(step.to)}로:{" "}
                      </span>
                      {number}
                      <span dangerouslySetInnerHTML={{ __html: inline(step.text, links) }} />
                    </span>
                    <span
                      className={`fig-seq-line${to < from ? " to-left" : ""}${step.reply ? " reply" : ""}`}
                      style={{ gridColumn: `${Math.min(from, to) + 1} / span ${span}` }}
                      aria-hidden="true"
                    />
                  </>
                )}
                {note}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function Figure({
  figure,
  links,
  mark,
  only,
  again,
}: {
  figure: FigureData;
  links: Links;
  /** 강조할 상자(주고받기 그림에서는 참여자나 단계)의 key들 */
  mark?: string[];
  /** 보여 줄 상자(주고받기 그림에서는 단계)의 key들. 없으면 모두 */
  only?: string[];
  again?: boolean;
}) {
  const kind = figure.kind ?? "flow";
  const all = figure.nodes ?? [];
  const nodes = only && kind === "flow" ? all.filter((n) => n.key !== undefined && only.includes(n.key)) : all;
  return (
    <figure className={`fig fig-${kind}${figure.dir === "right" ? " fig-right" : ""}${mark ? " fig-marked" : ""}`}>
      {again && <span className="label fig-again">앞에서 본 그림</span>}
      {kind === "flow" && <Flow nodes={nodes} links={links} mark={mark} />}
      {kind === "layers" && (
        <div className="fig-layers">
          <Layers nodes={nodes} links={links} mark={mark} />
        </div>
      )}
      {kind === "tree" && <Tree nodes={nodes} links={links} mark={mark} root />}
      {kind === "sequence" && <Sequence figure={figure} links={links} mark={mark} only={only} />}
      {figure.caption && <figcaption dangerouslySetInnerHTML={{ __html: inline(figure.caption, links) }} />}
    </figure>
  );
}

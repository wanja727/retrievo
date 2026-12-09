import type { FigureData, FigureNode } from "@/lib/lessonData";
import { inline } from "@/lib/lessonText";

/*
 * 그림 블록 (dev-lessons docs/lesson-data-format.md "그림"). 상자를 화살표로 이은 흐름 그림을 자료로 그린다.
 * 그림 파일(SVG)이 아니라 HTML이다: 글자가 본문과 같은 글꼴로 나오고, 좁은 화면에서 줄이 바뀌며, 검색과 화면 낭독기가 읽는다.
 * 순서가 있는 목록(ol)이라 화면 낭독기는 "5개 가운데 2번째"로 읽고, 화살표는 장식이라 읽지 않는다.
 */

type Links = Record<string, string>;

function Box({ node, links, mark }: { node: FigureNode; links: Links; mark?: string[] }) {
  const on = mark && node.key !== undefined && mark.includes(node.key);
  return (
    <div className={`fig-box${on ? " on" : ""}`}>
      <p className="fig-head">
        <strong className="fig-title" dangerouslySetInnerHTML={{ __html: inline(node.title, links) }} />
        {node.tag && <span className="fig-tag">{node.tag}</span>}
      </p>
      {node.text && <p className="fig-text" dangerouslySetInnerHTML={{ __html: inline(node.text, links) }} />}
      {node.rows && (
        <ul className="fig-rows">
          {node.rows.map((row, i) => (
            <li key={i}>{row}</li>
          ))}
        </ul>
      )}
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

export function Figure({
  figure,
  links,
  mark,
  only,
  again,
}: {
  figure: FigureData;
  links: Links;
  /** 강조할 상자의 key들 */
  mark?: string[];
  /** 보여 줄 상자의 key들. 없으면 모두 */
  only?: string[];
  again?: boolean;
}) {
  const nodes = only ? figure.nodes.filter((n) => n.key !== undefined && only.includes(n.key)) : figure.nodes;
  return (
    <figure className={`fig${figure.dir === "right" ? " fig-right" : ""}${mark ? " fig-marked" : ""}`}>
      {again && <span className="label fig-again">앞에서 본 그림</span>}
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
      {figure.caption && <figcaption dangerouslySetInnerHTML={{ __html: inline(figure.caption, links) }} />}
    </figure>
  );
}

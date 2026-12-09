import type { TryData } from "@/lib/lessonData";
import { highlight, inline } from "@/lib/lessonText";
import { RunCommands } from "./interactive";

/*
 * 직접 해 보기 블록 (dev-lessons docs/lesson-data-format.md "직접 해 보기").
 * 레슨의 출력을 만든 검증 코드를 독자가 받아서 한 줄씩 바꿔 돌려 본다.
 * 받는 법과 돌리는 명령은 모든 레슨이 같아서 틀이 만든다. 레슨은 돌릴 테스트, 고칠 파일, 실험만 적는다.
 */

const REPO = "wanja727/dev-lessons";

export function TryIt({ data, code, links }: { data: TryData; code?: string; links: Record<string, string> }) {
  const html = (text: string) => ({ __html: inline(text, links) });
  return (
    <div className="try">
      <p className="eyebrow try-eyebrow">직접 해 보기</p>
      <h3>{data.title}</h3>
      {data.intro && <p dangerouslySetInnerHTML={html(data.intro)} />}

      <ol className="try-flow">
        <li>
          <p className="try-step-title">받아서 한 번 돌려요</p>
          <RunCommands repo={REPO} test={data.test} docker={data.docker ?? false} />
        </li>
        <li>
          <p className="try-step-title">한 곳씩 바꾸고 같은 명령으로 다시 돌려요</p>
          <p>
            고칠 파일은{" "}
            <a href={`https://github.com/${REPO}/blob/main/${data.file}`} target="_blank" rel="noopener">
              <code>{data.file.split("/").pop()}</code>
            </a>
            이에요. 편집기로 열어 &ldquo;직접 해 보기&rdquo;를 찾아요. 돌리기 전에 결과를 먼저 예상해 보고, 다음 실험
            전에는 고친 곳을 되돌려요.
          </p>
          {code !== undefined && <pre dangerouslySetInnerHTML={{ __html: highlight(code) }} />}
          <ul className="try-steps">
            {data.steps.map((step) => (
              <li key={step.name}>
                <p>
                  <strong className="try-name">{step.name}</strong> <span dangerouslySetInnerHTML={html(step.do)} />
                </p>
                <details className="more">
                  <summary>결과 보기</summary>
                  <div className="stack">
                    <p dangerouslySetInnerHTML={html(step.result)} />
                    {step.output && <pre className="wrap">{step.output}</pre>}
                    {step.why && <p dangerouslySetInnerHTML={html(step.why)} />}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </li>
      </ol>
    </div>
  );
}

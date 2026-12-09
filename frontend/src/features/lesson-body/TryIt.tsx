import type { TryData } from "@/lib/lessonData";
import { highlight, inline } from "@/lib/lessonText";
import { RunCommands } from "./interactive";

/*
 * 직접 해 보기 블록 (dev-lessons docs/lesson-data-format.md "직접 해 보기").
 * 독자가 고장 난 코드를 받아, 실패하는 테스트를 통과하게 고친다. 바꿔서 구경하는 실습은 답을 알고 돌리게 되어
 * 배우는 것이 없었다. 그래서 임무마다 목표(테스트 통과)가 있고, 힌트와 풀이는 접어 둔다.
 * 받는 법과 돌리는 명령은 모든 레슨이 같아서 틀이 만든다. 레슨은 돌릴 테스트, 고칠 파일, 임무만 적는다.
 */

const REPO = "wanja727/dev-lessons";

export function TryIt({ data, codes, links }: { data: TryData; codes: Record<string, string>; links: Record<string, string> }) {
  const html = (text: string) => ({ __html: inline(text, links) });
  const code = (name?: string) => (name ? <pre dangerouslySetInnerHTML={{ __html: highlight(codes[name]) }} /> : null);
  return (
    <div className="try">
      <p className="eyebrow try-eyebrow">직접 해 보기</p>
      <h3>{data.title}</h3>
      {data.intro && <p dangerouslySetInnerHTML={html(data.intro)} />}

      <ol className="try-flow">
        <li>
          <p className="try-step-title">받아서 한 번 돌려요</p>
          <RunCommands repo={REPO} test={data.test} docker={data.docker ?? false} />
          <p>
            처음에는 임무가 모두 <code>FAILED</code>로 나와요. 그것이 시작 상태예요. 테스트 이름 바로 아랫줄이 실패한
            이유예요.
          </p>
        </li>
        <li>
          <p className="try-step-title">임무를 하나씩 고치고 같은 명령으로 다시 돌려요</p>
          <p>
            고칠 파일은{" "}
            <a href={`https://github.com/${REPO}/blob/main/${data.file}`} target="_blank" rel="noopener">
              <code>{data.file.split("/").pop()}</code>
            </a>
            이에요. 편집기로 열어 임무 안의 코드를 고치고, 그 임무가 <code>PASSED</code>로 바뀌면 성공이에요. 힌트와
            풀이는 막혔을 때만 열어요.
          </p>
          {code(data.code)}
          <ul className="try-steps">
            {data.steps.map((step) => (
              <li key={step.name}>
                <p>
                  <strong className="try-name">{step.name}</strong> <span dangerouslySetInnerHTML={html(step.do)} />
                </p>
                {code(step.code)}
                {step.symptom && (
                  <>
                    <p className="label">처음 돌리면 나오는 메시지</p>
                    <pre className="wrap">{step.symptom}</pre>
                  </>
                )}
                {step.hints?.map((hint, i) => (
                  <details className="more" key={i}>
                    <summary>힌트 {i + 1}</summary>
                    <div className="stack">
                      <p dangerouslySetInnerHTML={html(hint)} />
                    </div>
                  </details>
                ))}
                <details className="more">
                  <summary>풀이 보기</summary>
                  <div className="stack">
                    <p dangerouslySetInnerHTML={html(step.result)} />
                    {code(step.answer)}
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

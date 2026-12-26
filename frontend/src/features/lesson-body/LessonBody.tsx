import { Fragment, type ReactNode } from "react";
import type { Block, LessonPageData } from "@/lib/lessonData";
import { countWord, highlight, inline, lessonPath, noteMark, PREDICT_SLOT } from "@/lib/lessonText";
import { CiOutput, LessonFeedback, ModelAnswer, PredictChoices, PredictProvider, PredictResult, Quiz, RecallList } from "./interactive";
import { Figure } from "./Figure";
import { Widget } from "./widgets/Widget";
import "./lesson.css";

/*
 * 레슨 본문 (docs/lesson-standard.md 1장의 핵심 질문 구조). dev-lessons의 LessonPage.astro와 Blocks.astro를 옮겼다.
 * 서버에서 HTML로 그린다. 검색엔진이 읽는 것이 이 HTML이다. 누르는 것(예측, 확인 문제, 위젯)만 브라우저에서 움직인다.
 * 구역의 순서: 머리(도입부), 먼저 예측해 보기, 질문 1~N, 실무에서는, 보지 않고 답하기, 검증.
 * 구역의 id(predict, q1..., practice, recall)는 찾아보기의 ?at=q3와 본문 안의 #링크가 쓴다.
 */

type Links = Record<string, string>;

/** 레슨 글을 HTML로 넣는다. {{predict-result}} 자리에는 예측 결과를 넣는다 */
function Rich({ as: Tag = "p", text, links, className }: { as?: "p" | "li" | "h3" | "div" | "span" | "td" | "th"; text: string; links: Links; className?: string }) {
  const html = inline(text, links);
  if (!html.includes(PREDICT_SLOT)) return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  const parts = html.split(PREDICT_SLOT);
  return (
    <Tag className={className}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <PredictResult />}
          <span dangerouslySetInnerHTML={{ __html: part }} />
        </Fragment>
      ))}
    </Tag>
  );
}

function Code({ code }: { code: string }) {
  return <pre dangerouslySetInnerHTML={{ __html: highlight(code) }} />;
}

/** section: 이 블록들이 놓인 구역의 id. 확인 문제에 의견을 남길 때 어디의 문제인지 가리킨다 */
function Blocks({ blocks, slug, page, section }: { blocks: Block[]; slug: string; page: LessonPageData; section: string }) {
  const { codes, links } = page;
  return (
    <>
      {blocks.map((b, i) => (
        <Fragment key={i}>
          {b.p !== undefined && <Rich text={b.p} links={links} />}
          {b.muted !== undefined && <Rich text={b.muted} links={links} className="muted" />}
          {b.h3 !== undefined && <Rich as="h3" text={b.h3} links={links} />}
          {b.ol && (
            <ol className="plain-ol">
              {b.ol.map((item, j) => (
                <Rich key={j} as="li" text={item} links={links} />
              ))}
            </ol>
          )}
          {b.ul && (
            <ul>
              {b.ul.map((item, j) => (
                <Rich key={j} as="li" text={item} links={links} />
              ))}
            </ul>
          )}
          {b.code !== undefined &&
            (b.again ? (
              // 위로 올라가 다시 찾지 않도록 앞의 코드를 그 자리에 다시 보여 준다
              <div className="again">
                <span className="label">앞에서 본 코드</span>
                <Code code={codes[b.code]} />
              </div>
            ) : (
              <Code code={codes[b.code]} />
            ))}
          {b.code !== undefined && b.notes && (
            <ul className="code-note">
              {b.notes.map((n, j) => (
                <li key={j}>
                  <mark className="hl" dangerouslySetInnerHTML={{ __html: noteMark(n) }} />{" "}
                  <span dangerouslySetInnerHTML={{ __html: inline(n.text, links) }} />
                </li>
              ))}
            </ul>
          )}
          {b.prewrap !== undefined && <pre className="wrap">{b.prewrap}</pre>}
          {b.table && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {b.table.head.map((h, j) => (
                      <Rich key={j} as="th" text={h} links={links} />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.table.rows.map((row, j) => (
                    <tr key={j}>
                      {row.map((cell, k) => (
                        // 좁은 화면에서는 표를 카드로 쌓고, 칸 이름을 data-label로 붙인다
                        <td key={k} data-label={stripMarks(b.table!.head[k] ?? "")} dangerouslySetInnerHTML={{ __html: inline(cell, links) }} />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {b.callout !== undefined && <Rich as="div" text={b.callout} links={links} className="callout" />}
          {b.more && (
            <details className="more">
              <summary>{b.more.summary}</summary>
              <div className="stack">
                <Blocks blocks={b.more.body} slug={slug} page={page} section={section} />
              </div>
            </details>
          )}
          {b.ci && !b.ci.code && <CiOutput lesson={slug} outputKey={b.ci.key} label={b.ci.label} source={b.ci.source} />}
          {b.ci?.code && (
            <div className="ran">
              <span className="label">실행한 코드</span>
              <Code code={codes[b.ci.code]} />
              <CiOutput lesson={slug} outputKey={b.ci.key} label={b.ci.label} source={b.ci.source} />
            </div>
          )}
          {b.quiz && <Quiz quiz={b.quiz} slug={slug} section={section} />}
          {b.next !== undefined && (
            <p className="next">
              <strong>다음 질문:</strong> <span dangerouslySetInnerHTML={{ __html: inline(b.next, links) }} />
            </p>
          )}
          {b.widget && <Widget widget={b.widget} />}
          {b.figure !== undefined && (
            <Figure figure={page.figures[b.figure]} links={links} mark={b.mark} only={b.only} again={b.again} />
          )}
        </Fragment>
      ))}
    </>
  );
}

/** 표의 칸 이름에서 **굵게**, `코드` 표시를 뺀 글자 */
function stripMarks(s: string): string {
  return s.replace(/\*\*|`/g, "");
}

/**
 * 예측의 답을 밝히는 문단({{predict-result}}가 든 문단)을 찾는다. 예측의 해설 아래에 그 질문으로 가는 링크를 단다.
 * 레슨에 predict.explain이 없으면 이 문단을 해설로 쓴다.
 */
function findReveal(page: LessonPageData): { id: string; label: string; text: string } | undefined {
  const search = (blocks: Block[]): string | undefined => {
    for (const b of blocks) {
      if (b.p?.includes("{{predict-result}}")) return b.p;
      const inner = b.more && search(b.more.body);
      if (inner) return inner;
    }
  };
  const strip = (s: string) => s.replace(/\s*\{\{predict-result\}\}/g, "");
  for (const [i, q] of page.questions.entries()) {
    const text = search(q.body);
    if (text) return { id: q.id, label: `질문 ${i + 1}`, text: strip(text) };
  }
  const text = page.practice && search(page.practice.body);
  if (text) return { id: "practice", label: "실무에서는", text: strip(text) };
}

/** 본문을 읽는 구역과 위젯으로 나눈다. 위젯은 읽는 폭보다 넓게 쓰므로 읽는 구역 밖에 둔다 */
function groups(body: Block[]): ({ widget: NonNullable<Block["widget"]> } | { blocks: Block[] })[] {
  const out: ({ widget: NonNullable<Block["widget"]> } | { blocks: Block[] })[] = [{ blocks: [] }];
  for (const b of body) {
    if (b.widget) out.push({ widget: b.widget }, { blocks: [] });
    else (out[out.length - 1] as { blocks: Block[] }).blocks.push(b);
  }
  return out.filter((g, i) => i === 0 || "widget" in g || g.blocks.length > 0);
}

function Section({
  id,
  name,
  body,
  head,
  slug,
  page,
}: {
  id: string;
  /** 구역의 이름. 의견을 남길 때 어느 구역인지 사람이 읽는 말로 함께 보낸다 */
  name: string;
  body: Block[];
  head: ReactNode;
  slug: string;
  page: LessonPageData;
}) {
  return (
    <section id={id}>
      {groups(body).map((g, gi) =>
        "widget" in g ? (
          <Widget key={gi} widget={g.widget} />
        ) : (
          <div key={gi} className="read stack">
            {gi === 0 && head}
            <Blocks blocks={g.blocks} slug={slug} page={page} section={id} />
          </div>
        ),
      )}
      <div className="read">
        <LessonFeedback
          label="이 부분에 의견 보내기"
          target={{ surface: "LESSON", lessonKey: slug, section: id, about: name, context: { 구역: name } }}
        />
      </div>
    </section>
  );
}

export function LessonBody({ slug, page, after }: { slug: string; page: LessonPageData; after?: ReactNode }) {
  const { predict, questions, practice, interview, links, codes } = page;
  const count = countWord(questions.length);
  // 면접 답의 순서: 모범 답의 칸 이름을 잇는다. 마지막 "경험"은 "내 경험"으로 읽는다
  const order = interview.model.map((m) => (m.label === "경험" ? "내 경험" : m.label)).join(" → ");
  const reveal = findReveal(page);
  const predictConfig = {
    storageKey: predict.storageKey,
    answer: predict.answer,
    labels: Object.fromEntries(predict.options.map((o) => [o.value, o.label])),
  };

  return (
    <PredictProvider config={predictConfig}>
      <article className="lesson-doc">
        <header className="top">
          {/* 과정 이름은 어디에 있는지 알려 주므로 제목 앞에, 시간과 먼저 배울 레슨은 제목을 읽고 판단하므로 제목 뒤에 둔다 */}
          <p className="unit">{page.unit}</p>
          <h1>{page.title}</h1>
          <p className="meta">
            <span className="m-time">약 {page.minutes}분</span>
            <span className="m-pre">
              먼저 배울 레슨{" "}
              {page.prerequisites.length === 0
                ? "없음"
                : page.prerequisites.map((p, i) => (
                    <Fragment key={p.slug}>
                      {i > 0 && ", "}
                      <a href={lessonPath(p.slug)}>{p.title}</a>
                    </Fragment>
                  ))}
            </span>
          </p>
          {page.intro && (
            <>
              <p className="eyebrow e-intro">들어가며</p>
              {page.intro.map((t, i) => (
                <Rich key={i} text={t} links={links} className="lede" />
              ))}
            </>
          )}
          <p className="eyebrow e-goals">이 레슨에서 답할 질문</p>
          <p className="muted goals-lead">
            이 레슨을 마치면 아래 {count} 질문에 자료를 보지 않고 답할 수 있어요.
            {page.intro ? (
              practice && (
                <>
                  {" "}
                  마지막에는 <a href="#practice">실무에서 쓰는 코드</a>를 봐요.
                </>
              )
            ) : (
              <> 장 하나가 질문 하나에 답해요.</>
            )}
          </p>
          <ol className="goals">
            {questions.map((q) => (
              <li key={q.id}>
                <a href={`#${q.id}`}>{q.title}</a>
              </li>
            ))}
          </ol>
          <p className="muted assume">
            <strong>알고 있다고 보는 것:</strong> <span dangerouslySetInnerHTML={{ __html: inline(page.assume, links) }} />
          </p>
        </header>

        <section id="predict" className="read">
          <p className="eyebrow">먼저 예측해 보기</p>
          <h2>{predict.title}</h2>
          <Rich text={predict.text} links={links} />
          {predict.code && <Code code={codes[predict.code]} />}
          <div className="panel">
            {/* 모든 레슨에 공통인 안내라 레슨 자료에 적지 않고 여기 한 곳에 둔다 */}
            <p className="muted">아직 배우기 전이라 틀려도 괜찮아요. 떠오르는 대로 골라 보세요.</p>
            <span className="label">{predict.label}</span>
            <PredictChoices
              options={predict.options}
              explainHtml={predict.explain ? inline(predict.explain, links) : reveal && inline(reveal.text, links)}
              reveal={reveal && { id: reveal.id, label: reveal.label }}
            />
          </div>
          <LessonFeedback
            label="이 문제에 의견 보내기"
            target={{
              surface: "LESSON_QUIZ",
              lessonKey: slug,
              section: "predict",
              about: predict.title,
              context: {
                문제: `${predict.title}\n${predict.text}`,
                보기: predict.options.map((o) => o.label).join("\n"),
                정답: predictConfig.labels[predict.answer] ?? predict.answer,
              },
            }}
          />
        </section>

        {questions.map((q, i) => (
          <Section
            key={q.id}
            id={q.id}
            name={`질문 ${i + 1}: ${q.title}`}
            body={q.body}
            slug={slug}
            page={page}
            head={
              <>
                <p className="eyebrow">질문 {i + 1}</p>
                <h2>{q.title}</h2>
                <div className="answer">
                  <span className="label">결론</span>
                  <Rich text={q.conclusion.lead} links={links} className="lead" />
                  {q.conclusion.sub && <Rich text={q.conclusion.sub} links={links} className="sub" />}
                  {q.conclusion.subList && (
                    <ul className="sub">
                      {q.conclusion.subList.map((s, j) => (
                        <Rich key={j} as="li" text={s} links={links} />
                      ))}
                    </ul>
                  )}
                </div>
              </>
            }
          />
        ))}

        {practice && (
          <Section
            id="practice"
            name={`실무에서는: ${practice.title ?? "스프링에서는 이렇게 써요"}`}
            body={practice.body}
            slug={slug}
            page={page}
            head={
              <>
                <p className="eyebrow">실무에서는</p>
                <h2>{practice.title ?? "스프링에서는 이렇게 써요"}</h2>
              </>
            }
          />
        )}

        <section id="recall" className="read">
          <p className="eyebrow">보지 않고 답하기</p>
          <h2>{count} 질문에 직접 답해 보세요</h2>
          <p>
            위로 올라가지 말고, 질문마다 소리 내어 말하거나 머릿속으로 먼저 답해 보세요. 그다음에 모범 답을 열어 비교해요.
            읽을 때 안다고 느낀 것과 꺼낼 수 있는 것은 달라요.
          </p>
          <RecallList items={questions.map((q) => ({ id: q.id, q: q.title, a: q.recall }))} />

          <h3 className="interview-q">면접 질문: &ldquo;{interview.question}&rdquo;</h3>
          <p>
            {count} 답을 하나로 이어서, 1분 안에 말해 보세요. {order} 순서예요. 말해 본 뒤에 모범 답을 열어요.
          </p>
          <ModelAnswer model={interview.model} />
          <LessonFeedback
            label="이 부분에 의견 보내기"
            target={{
              surface: "LESSON_QUIZ",
              lessonKey: slug,
              section: "recall",
              about: "보지 않고 답하기",
              context: { 구역: "보지 않고 답하기", "면접 질문": interview.question },
            }}
          />
        </section>

        {after}

        <section className="read" id="verified">
          <Rich text={page.verified} links={links} className="verified-line" />
        </section>

        <Rich as="div" text={page.footer} links={links} className="lesson-footer" />
      </article>
    </PredictProvider>
  );
}

/**
 * 레슨 본문 자료를 빌드 전에 가져와 .lessons/에 JSON으로 적는다. `pnpm build`와 `pnpm dev`가 먼저 실행한다.
 *
 * 콘텐츠는 dev-lessons 저장소에 있다 (레슨 YAML, 문제, 검증 테스트, CI). 이 앱은 그 자료로 화면만 그린다.
 *   - 레슨 목록:  site/src/content/lessons/*.md 의 머리말 (스키마는 dev-lessons site/src/content.config.ts)
 *   - 레슨 본문:  site/src/content/lesson-pages/*.yaml (형식은 dev-lessons docs/lesson-data-format.md)
 *   - 찾아보기:   site/src/content/terms/*.yaml (같은 문서의 "찾아보기 카드")
 *
 * 어디서 가져오는지:
 *   1. LESSONS_DIR 환경 변수: dev-lessons 저장소의 로컬 경로. 레슨을 고치면서 앱에서 볼 때 쓴다
 *   2. 이 저장소 옆에 dev-lessons가 있으면(../../dev-lessons) 그것
 *   3. 둘 다 없으면(Vercel, CI) GitHub에서 main의 압축 파일을 한 번 내려받는다. LESSONS_REF로 브랜치를 바꾼다
 *
 * 서브모듈을 쓰지 않는 이유: 서브모듈은 커밋을 고정해서, 레슨이 바뀔 때마다 이 저장소에 커밋을 하나 더 해야 한다.
 * 내려받기는 다시 빌드하기만 하면(Vercel Deploy Hook) 최신 레슨이 들어간다. 백엔드가 배포 때 dev-lessons main을
 * 받아 문제를 넣는 것과 같은 방식이다 (.github/workflows/backend.yml).
 *
 * 자료가 틀리면 빌드를 멈춘다. dev-lessons의 Astro 빌드가 하던 확인(목록과 본문의 값이 같은지, 확인 문제, 예측 답,
 * 위젯의 칸)을 여기서도 한다.
 *
 * 내놓는 것:
 *   .lessons/index.json        본문이 있는 레슨의 목록 (order 순)
 *   .lessons/pages/<slug>.json  본문. 설계 때만 쓰는 칸(covers, claims 같은 것)은 뺀다
 *   .lessons/terms.json        찾아보기 카드. 가리키는 레슨과 질문을 이름과 제목으로 풀어 둔다
 *   public/lesson-pages/<slug>.json  본문과 같은 것. 복습 중 레슨 엿보기(LessonPeek)가 브라우저에서 받는다
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { parse } from "yaml";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "..");
const out = path.join(frontend, ".lessons");
const publicPages = path.join(frontend, "public", "lesson-pages");
const DIRS = ["lessons", "lesson-pages", "terms"];
const REPO = "wanja727/dev-lessons";

/** 파일 이름(상대 경로) → 내용. 레슨 목록, 본문, 찾아보기 폴더의 파일만 담는다 */
async function loadFiles() {
  const local = process.env.LESSONS_DIR || path.resolve(frontend, "../../dev-lessons");
  if (existsSync(path.join(local, "site/src/content/lesson-pages"))) {
    console.log(`레슨 자료: ${local}`);
    const files = new Map();
    for (const dir of DIRS) {
      const base = path.join(local, "site/src/content", dir);
      for (const name of readdirSync(base)) files.set(`${dir}/${name}`, readFileSync(path.join(base, name), "utf8"));
    }
    return files;
  }
  if (process.env.LESSONS_DIR) throw new Error(`LESSONS_DIR(${local})에 site/src/content/lesson-pages가 없다`);
  const ref = process.env.LESSONS_REF || "main";
  const url = `https://codeload.github.com/${REPO}/tar.gz/refs/heads/${ref}`;
  console.log(`레슨 자료: ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`레슨 자료를 내려받지 못했다: ${res.status} ${url}`);
  return untar(gunzipSync(Buffer.from(await res.arrayBuffer())));
}

/** tar에서 site/src/content/{lessons,lesson-pages,terms}/ 아래 파일만 꺼낸다. GitHub 압축 파일은 맨 위에 폴더가 하나 있다 */
function untar(buf) {
  const files = new Map();
  const str = (b) => b.toString("utf8").replace(/\0.*$/s, "");
  let longName = null;
  for (let at = 0; at + 512 <= buf.length; ) {
    const header = buf.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const size = parseInt(str(header.subarray(124, 136)).trim() || "0", 8);
    const type = String.fromCharCode(header[156]);
    const prefix = str(header.subarray(345, 500));
    let name = longName ?? (prefix ? `${prefix}/` : "") + str(header.subarray(0, 100));
    longName = null;
    const body = buf.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (type === "x") {
      // pax 확장 머리: "길이 path=값\n" 줄들
      const m = /\d+ path=([^\n]*)\n/.exec(body.toString("utf8"));
      if (m) longName = m[1];
      continue;
    }
    if (type !== "0" && type !== "\0") continue;
    name = name.split("/").slice(1).join("/");
    const m = /^site\/src\/content\/(lessons|lesson-pages|terms)\/([^/]+)$/.exec(name);
    if (m) files.set(`${m[1]}/${m[2]}`, body.toString("utf8"));
  }
  return files;
}

/** .md의 머리말(--- 사이의 YAML) */
function frontMatter(text, file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) throw new Error(`${file}: 머리말이 없다`);
  return parse(m[1]);
}

const PAGE_KEYS = [
  "title", "description", "unit", "minutes", "prerequisites", "assume", "intro",
  "codes", "figures", "links", "predict", "questions", "practice", "interview", "verified", "footer",
];
const QUESTION_KEYS = ["id", "title", "conclusion", "body", "recall"];
const BLOCKS = ["p", "muted", "h3", "ol", "ul", "code", "prewrap", "table", "callout", "more", "ci", "quiz", "next", "widget", "figure"];
const WIDGETS = ["classify", "toggle", "steps", "compare", "timeline", "custom"];
const CUSTOM = [
  "jpa-n-plus-1/LazyGrid", "jpa-n-plus-1/QuerySim", "jpa-n-plus-1/PagingCut",
  "connection-pool/NewOrPooled", "connection-pool/BorrowReturn", "connection-pool/PoolSim",
  "tx-basics/Visibility",
];

function pick(obj, keys) {
  return Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
}

const FIGURE_KINDS = ["flow", "layers", "sequence", "tree"];

/** 그림에서 mark와 only가 가리킬 수 있는 key들 */
function figureKeys(fig) {
  if (fig.kind === "sequence") return [...fig.lanes.map((l) => l.key), ...fig.steps.map((s) => s.key)].filter(Boolean);
  const walk = (nodes) => nodes.flatMap((n) => [n.key, ...walk(n.inside ?? []), ...walk(n.children ?? [])]);
  return walk(fig.nodes).filter(Boolean);
}

/** 그림 자료를 확인한다 (dev-lessons docs/lesson-data-format.md "그림") */
function checkFigure(slug, name, fig) {
  const fail = (why) => {
    throw new Error(`레슨 '${slug}': 그림 '${name}': ${why}`);
  };
  const kind = fig.kind ?? "flow";
  if (!FIGURE_KINDS.includes(kind)) fail(`모르는 종류 '${kind}'. ${FIGURE_KINDS.join(", ")} 가운데 하나다`);
  if (kind === "sequence") {
    if (!Array.isArray(fig.lanes) || fig.lanes.length < 2 || fig.lanes.length > 4) fail("lanes는 2~4개다. 넷을 넘으면 좁은 화면에서 읽히지 않는다");
    if (fig.lanes.some((l) => !l.key || !l.title)) fail("lanes에는 key와 title이 있어야 한다");
    if (!Array.isArray(fig.steps) || fig.steps.length === 0) fail("steps가 없다");
    const lanes = fig.lanes.map((l) => l.key);
    for (const s of fig.steps) {
      if (!s.text) fail("steps에는 text가 있어야 한다");
      if (!lanes.includes(s.from) || !lanes.includes(s.to)) fail(`단계 '${s.text}'의 from, to가 lanes에 없다`);
    }
    return;
  }
  const depth = (nodes) => (nodes?.length ? 1 + Math.max(...nodes.map((n) => depth(n.children))) : 0);
  const all = (nodes) => nodes.flatMap((n) => [n, ...all(n.inside ?? []), ...all(n.children ?? [])]);
  if (!Array.isArray(fig.nodes) || fig.nodes.length === 0 || all(fig.nodes).some((n) => !n.title)) {
    fail("nodes에는 title이 있는 상자가 하나 이상 있어야 한다");
  }
  if (kind === "layers" && (fig.nodes.length < 2 || fig.nodes.length > 5)) fail("겹은 2~5개다. 다섯을 넘으면 좁은 화면에서 안쪽이 너무 좁아진다");
  if (kind === "tree" && depth(fig.nodes) > 4) fail("트리는 네 단까지다");
  if (kind !== "tree" && all(fig.nodes).some((n) => n.children)) fail("children은 트리 그림에서만 쓴다");
  if (kind !== "flow" && all(fig.nodes).some((n) => n.inside || n.arrow)) fail("inside와 arrow는 흐름 그림에서만 쓴다");
}

/** 본문 블록을 확인한다. dev-lessons의 Blocks.astro, Widget.astro, LessonPage.astro가 빌드 때 하던 확인과 같다 */
function checkBlocks(slug, blocks, page) {
  const { codes, links, figures } = page;
  for (const b of blocks) {
    if (!BLOCKS.some((k) => k in b)) throw new Error(`레슨 '${slug}': 모르는 블록 ${JSON.stringify(b).slice(0, 80)}`);
    for (const name of [b.code, b.ci?.code].filter(Boolean)) {
      if (!(name in codes)) throw new Error(`레슨 '${slug}': codes에 '${name}'이 없다`);
    }
    if (b.figure !== undefined) {
      const fig = figures[b.figure];
      if (!fig) throw new Error(`레슨 '${slug}': figures에 '${b.figure}'가 없다`);
      const keys = figureKeys(fig);
      for (const key of [...(b.mark ?? []), ...(b.only ?? [])]) {
        if (!keys.includes(key)) throw new Error(`레슨 '${slug}': 그림 '${b.figure}'에 key가 '${key}'인 것이 없다`);
      }
      if (b.only && !["flow", "sequence"].includes(fig.kind ?? "flow")) {
        throw new Error(`레슨 '${slug}': 그림 '${b.figure}'(${fig.kind})에는 only를 쓸 수 없다. 흐름과 주고받기 그림에서만 쓴다`);
      }
    }
    if (b.more) checkBlocks(slug, b.more.body, page);
    if (b.widget) checkWidget(slug, b.widget);
    for (const text of JSON.stringify(b).matchAll(/\]\(link:([^)\s]+)\)/g)) {
      if (!links[text[1]]) throw new Error(`레슨 '${slug}': links에 '${text[1]}'가 없다`);
    }
  }
}

function checkWidget(slug, w) {
  if (!WIDGETS.includes(w.kind)) throw new Error(`레슨 '${slug}': 모르는 위젯 종류 ${w.kind}`);
  if (w.kind === "custom" && !CUSTOM.includes(w.name)) {
    throw new Error(`레슨 '${slug}': 레슨 전용 위젯 '${w.name}'이 앱에 없다 (frontend/src/features/lesson-body/widgets/custom)`);
  }
  const has = (key) => (w.layout ?? []).includes(key);
  if (w.kind === "compare") {
    if (!has("sides") || w.sides?.length !== 2) throw new Error(`레슨 '${slug}': compare 위젯은 layout에 sides가 있고 sides는 칸 둘이다`);
    for (const scene of [w.initial, ...Object.values(w.scenes ?? {})]) {
      (scene?.sides ?? []).forEach((side, i) => {
        for (const m of side?.marks ?? []) {
          if (!w.sides[i].items.some((it) => it.name === m.name)) {
            throw new Error(`레슨 '${slug}': compare 위젯의 '${w.sides[i].label}' 칸에 '${m.name}' 항목이 없다`);
          }
        }
      });
    }
  }
  if (w.kind === "timeline" && (!has("timeline") || w.lanes?.length !== 2)) {
    throw new Error(`레슨 '${slug}': timeline 위젯은 layout에 timeline이 있고 lanes는 이름 둘이다`);
  }
}

function buildPage(slug, raw, listed) {
  for (const key of ["title", "unit", "minutes"]) {
    if (listed[key] !== raw[key]) {
      throw new Error(`레슨 '${slug}': ${key}가 레슨 목록(${listed[key]})과 본문 자료(${raw[key]})에서 다르다`);
    }
  }
  const page = pick(raw, PAGE_KEYS);
  page.codes ??= {};
  page.figures ??= {};
  for (const [name, fig] of Object.entries(page.figures)) checkFigure(slug, name, fig);
  page.links ??= {};
  page.prerequisites ??= [];
  page.questions = raw.questions.map((q) => pick(q, QUESTION_KEYS));
  if (page.questions.length < 3 || page.questions.length > 6) throw new Error(`레슨 '${slug}': 질문은 3~6개다`);
  for (const q of page.questions) {
    const quiz = q.body.find((b) => "quiz" in b)?.quiz;
    if (!quiz) throw new Error(`레슨 '${slug}' ${q.id}: 확인 문제(quiz)가 없다`);
    if (quiz.answer < 1 || quiz.answer > quiz.options.length) throw new Error(`레슨 '${slug}' ${q.id}: quiz.answer는 보기 번호(1부터)다`);
    // YAML은 "- null", "- 304" 같은 보기를 글자가 아닌 값으로 읽는다. 화면에는 적힌 그대로 보인다
    quiz.options = quiz.options.map(String);
    checkBlocks(slug, q.body, page);
  }
  if (page.practice) {
    page.practice = pick(page.practice, ["title", "body"]);
    checkBlocks(slug, page.practice.body, page);
  }
  if (!page.predict.options.some((o) => o.value === page.predict.answer)) {
    throw new Error(`레슨 '${slug}': predict.answer '${page.predict.answer}'가 options에 없다`);
  }
  if (page.predict.code && !(page.predict.code in page.codes)) throw new Error(`레슨 '${slug}': codes에 '${page.predict.code}'가 없다`);
  if (!page.interview?.model || page.interview.model.length < 3) throw new Error(`레슨 '${slug}': interview.model은 3개 이상이다`);
  return page;
}

/**
 * 찾아보기 카드. dev-lessons의 terms.astro가 하던 것과 같다: 카드가 가리키는 레슨과 질문을 찾아 이름과 제목을 붙이고,
 * 없으면 빌드를 멈춘다. 이름과 다른 이름이 두 카드에 겹쳐도 멈춘다 (어느 카드를 보여 줄지 모호하다)
 */
function buildTerms(files, lessons, pages) {
  const termFiles = [...files].filter(([name]) => /^terms\/.+\.yaml$/.test(name)).sort(([a], [b]) => a.localeCompare(b));
  const place = (key, lesson, at) => {
    const page = pages.get(lesson);
    const listed = lessons.find((l) => l.page === lesson);
    if (!page || !listed) throw new Error(`찾아보기 카드 '${key}': 레슨 '${lesson}'이 없다`);
    if (at === "practice") {
      if (!page.practice) throw new Error(`찾아보기 카드 '${key}': 레슨 '${lesson}'에 실무에서는 구역이 없다`);
      return { slug: lesson, at, lesson: listed.title, where: "실무에서는", title: page.practice.title ?? "" };
    }
    const q = page.questions.find((x) => x.id === at);
    if (!q) throw new Error(`찾아보기 카드 '${key}': 레슨 '${lesson}'에 ${at}이 없다`);
    return { slug: lesson, at, lesson: listed.title, where: `질문 ${at.slice(1)}`, title: q.title };
  };
  const seen = new Map();
  const units = [];
  const cards = [];
  for (const [name, text] of termFiles) {
    const file = parse(text);
    if (!file?.course || !Array.isArray(file.terms) || file.terms.length === 0) throw new Error(`${name}: course와 terms가 있어야 한다`);
    units.push(String(file.course));
    for (const t of file.terms) {
      if (!/^[a-z0-9-]+$/.test(t.key ?? "")) throw new Error(`${name}: 카드 key '${t.key}'는 영문 소문자, 숫자, -만 쓴다`);
      const aliases = (t.aliases ?? []).map(String);
      for (const n of [t.key, t.name, ...aliases].map((n) => String(n).toLowerCase())) {
        const other = seen.get(n);
        if (other && other !== t.key) throw new Error(`찾아보기 카드 '${t.key}': '${n}'가 카드 '${other}'와 겹친다`);
        seen.set(n, t.key);
      }
      cards.push({
        key: t.key,
        name: String(t.name),
        aliases,
        summary: String(t.summary),
        draft: t.status === "draft",
        main: place(t.key, t.lesson, t.at),
        also: (t.also ?? []).map((a) => place(t.key, a.lesson, a.at)),
      });
    }
  }
  return { units: units.join(", "), cards }; // 파일에 적은 순서(배우는 순서)대로 둔다
}

async function main() {
  const files = await loadFiles();
  const lessons = [];
  for (const [name, text] of files) {
    if (name.startsWith("lessons/") && name.endsWith(".md")) lessons.push(frontMatter(text, name));
  }
  rmSync(out, { recursive: true, force: true });
  rmSync(publicPages, { recursive: true, force: true });
  mkdirSync(path.join(out, "pages"), { recursive: true });
  mkdirSync(publicPages, { recursive: true });

  const index = [];
  const pages = new Map();
  for (const [name, text] of files) {
    const m = /^lesson-pages\/(.+)\.yaml$/.exec(name);
    if (!m) continue;
    const slug = m[1];
    const raw = parse(text);
    // 설계 단계(stage: design)의 파일은 페이지를 만들지 않는다. stage를 적지 않으면 full이다
    if (raw.stage === "design") continue;
    const listed = lessons.find((l) => l.page === slug);
    if (!listed) throw new Error(`레슨 '${slug}': site/src/content/lessons에 page가 '${slug}'인 항목이 없다`);
    const page = buildPage(slug, raw, listed);
    pages.set(slug, page);
    writeFileSync(path.join(out, "pages", `${slug}.json`), JSON.stringify(page));
    writeFileSync(path.join(publicPages, `${slug}.json`), JSON.stringify(page));
    index.push({
      slug,
      title: listed.title,
      unit: listed.unit,
      order: listed.order,
      summary: listed.summary,
      description: raw.description,
      minutes: listed.minutes,
      updated: new Date(listed.updated).toISOString().slice(0, 10),
    });
  }
  if (index.length === 0) throw new Error("본문이 있는 레슨이 하나도 없다");
  index.sort((a, b) => a.order - b.order);
  writeFileSync(path.join(out, "index.json"), JSON.stringify(index));
  const terms = buildTerms(files, lessons, pages);
  writeFileSync(path.join(out, "terms.json"), JSON.stringify(terms));
  console.log(`레슨 ${index.length}개, 찾아보기 카드 ${terms.cards.length}개를 .lessons/에 적었다`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

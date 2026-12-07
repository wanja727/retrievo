/*
 * 레슨 본문의 글과 코드를 HTML로 바꾼다. dev-lessons의 site/src/lib/inline.ts, highlight.ts를 옮겼다.
 * 입력은 레슨 자료 파일(dev-lessons)의 글이다. 글자는 모두 이스케이프하고, 정해 둔 표시만 태그로 바꾼다.
 */

/** 자료의 글. YAML이 null, 숫자로 읽은 보기(- null, - 304)도 글자로 다룬다 */
const escape = (s: unknown) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 예측 결과가 들어갈 자리. 본문을 그릴 때 이 자리에 예측 결과 컴포넌트를 넣는다 (Rich) */
export const PREDICT_SLOT = "\u0001predict-result\u0001";

/** 레슨 본문 주소. 레슨 사이의 링크(lesson:슬러그)와 사이트맵이 쓴다 */
export function lessonPath(slug: string): string {
  return `/lessons/${encodeURIComponent(slug)}`;
}

function href(target: string, links: Record<string, string>): string {
  if (target.startsWith("lesson:")) return lessonPath(target.slice(7));
  if (target.startsWith("link:")) {
    const url = links[target.slice(5)];
    if (!url) throw new Error(`자료 파일의 links에 '${target.slice(5)}'가 없다`);
    return url;
  }
  return target;
}

/**
 * 레슨 자료의 글 (docs/lesson-data-format.md "글 쓰는 법"). 표시는 세 가지뿐이다: **굵게**, `코드`, [글](주소).
 * 주소 자리의 link:이름 은 자료 파일의 links에서 찾고, lesson:슬러그 는 그 레슨 페이지로 간다.
 * 바깥 주소는 새 탭에서 연다. 앱 안에서 레슨을 읽다가 다른 사이트로 넘어가지 않게 한다
 */
export function inline(text: string, links: Record<string, string> = {}): string {
  // 코드 조각을 먼저 떼어 둔다. 그 안의 *, [ 같은 글자는 표시로 읽지 않는다
  const codes: string[] = [];
  let out = String(text).replace(/`([^`]+)`/g, (_, code: string) => {
    codes.push(`<code>${escape(code)}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  out = escape(out);
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, target: string) => {
    const url = href(target, links);
    const external = /^https?:\/\//.test(url);
    return `<a href="${url}"${external ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;
  });
  out = out.replace(/\{\{predict-result\}\}/g, PREDICT_SLOT);
  return out.replace(/\u0000(\d+)\u0000/g, (_, i: string) => codes[Number(i)]);
}

/** 확인 문제와 보기의 글: `코드`만 코드 조각으로 바꾸고 나머지는 글자 그대로 */
export function inlineCode(text: string): string {
  return escape(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}

/** 질문 수를 글로: "네 질문", "다섯 질문" */
export function countWord(n: number): string {
  return ["", "한", "두", "세", "네", "다섯", "여섯"][n] ?? String(n);
}

/*
 * 코드 블록의 색. 자바, JPQL·SQL, 설정 파일이 한 블록에 섞여 있어서 가볍게만 나눈다.
 * - 주석(//, --, 줄 맨 앞의 #), 문자열, 어노테이션, 키워드에 색을 준다
 *   주소(https://...)의 //와 명령 옵션(--rm)의 --는 주석으로 읽지 않는다
 * - [[이렇게]] 감싼 부분은 강조 표시한다. 이 줄에서 봐야 할 곳을 가리킬 때 쓴다
 * - 줄 끝의 ⤶ 는 "좁은 화면에서만 줄을 바꾼다"는 표시다. 넓은 화면에서는 다음 줄과 빈칸 하나로 이어진다.
 *   ⤷ 는 빈칸 없이 이어진다 (메서드 체인처럼 붙여 써야 하는 곳)
 */
const KEYWORDS = [
  // 자바
  "class", "interface", "public", "private", "protected", "static", "final", "void", "new", "return",
  "for", "if", "else", "while", "try", "catch", "throw", "throws", "extends", "implements", "null", "true", "false",
  // SQL
  "select", "from", "where", "join", "left", "inner", "on", "in", "order", "by", "limit", "offset",
  "insert", "into", "values", "update", "set", "delete", "and", "or", "group", "having", "any",
];

const TOKEN = new RegExp(
  [
    "(\\[\\[.+?\\]\\])", // 1 강조
    "[A-Za-z][A-Za-z0-9+.-]*:\\/\\/", // 주소의 ://. 색 없이 넘긴다. 뒤의 //를 주석으로 읽지 않게 한다
    "(\\/\\/.*$|--(?![A-Za-z0-9]).*$|^\\s*#.*$)", // 2 주석. --local 같은 명령 옵션은 주석이 아니다
    '("""[\\s\\S]*?"""|"(?:[^"\\\\\\n]|\\\\.)*")', // 3 문자열 (여러 줄 텍스트 블록 포함)
    "(@[A-Za-z]\\w*)", // 4 어노테이션
    `\\b(${KEYWORDS.join("|")})\\b`, // 5 키워드
  ].join("|"),
  "gm",
);

const escapeCode = (s: unknown) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** 주석과 문자열 안에 있는 [[강조]]도 살린다 */
const marks = (s: string) => s.replace(/\[\[(.+?)\]\]/g, '<mark class="hl">$1</mark>');

function tokens(text: string): string {
  return text.replace(TOKEN, (m, mark?: string, comment?: string, str?: string, anno?: string, key?: string) => {
    // 강조한 부분 안에도 문법 색을 입힌다. 안 그러면 같은 단어가 강조 안팎에서 다른 색이 된다
    if (mark) return `<mark class="hl">${tokens(mark.slice(2, -2))}</mark>`;
    if (comment) return `<span class="c-com">${marks(comment)}</span>`;
    if (str) return `<span class="c-str">${marks(str)}</span>`;
    if (anno) return `<span class="c-key c-anno">${anno}</span>`;
    if (key) return `<span class="c-key">${key}</span>`;
    return m;
  });
}

/**
 * ⤶, ⤷ 뒤의 줄바꿈과 들여쓰기를 좁은 화면용(sb-n)으로 감싸고, 넓은 화면에서 대신 보일 것(sb-w)을 옆에 둔다.
 * 어느 쪽을 보일지는 lesson.css가 화면 폭으로 정한다. 표시가 주석이나 문자열 색 안에 있어도 되게 닫는 태그는 건너뛴다
 */
function softBreaks(html: string): string {
  return html.replace(
    /([⤶⤷])((?:<\/span>)*)\r?\n( *)/g,
    (_, kind: string, closing: string, indent: string) =>
      `${closing}<span class="sb-n">\n${indent}</span><span class="sb-w">${kind === "⤶" ? " " : ""}</span>`,
  );
}

export function highlight(code: string): string {
  return softBreaks(tokens(escapeCode(code.replace(/\n$/, ""))));
}

/** 코드 아래 설명의 표시한 부분. as: code면 코드처럼 색을 입히고, str과 anno는 그 색 하나로 칠한다 */
export function noteMark(note: { mark: string; as?: string }): string {
  if (note.as === "code") return highlight(note.mark);
  if (note.as === "str") return `<span class="c-str">${escapeCode(note.mark)}</span>`;
  if (note.as === "anno") return `<span class="c-key c-anno">${escapeCode(note.mark)}</span>`;
  return escapeCode(note.mark);
}

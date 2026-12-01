// 문제 해설은 마크다운의 작은 부분만 쓴다 (dev-lessons의 lesson-standard: 굵은 결론으로 시작).
// 문단(빈 줄), 목록("- "), 굵게(**), 인라인 코드(`)만 읽는다. 나머지는 글자 그대로 둔다.
// "*/*" 같은 글자가 해설에 나오므로 별 하나짜리 기울임은 읽지 않는다.

// 굵은 결론 안에 코드가 들어가기도 해서(**`issue()`에는 …**) 굵게는 따로 표시한다.
export type Inline = { kind: "text" | "code"; text: string; strong?: true };
export type Block = { kind: "p"; inlines: Inline[] } | { kind: "ul"; items: Inline[][] };

const BULLET = /^\s*[-*]\s+/;

export function parseInline(text: string): Inline[] {
  // 코드와 ** 표시로 자른다. 코드 안의 **는 코드의 일부다.
  type Token = { kind: "text" | "code"; text: string } | { kind: "mark" };
  const tokens: Token[] = [];
  const re = /`([^`]+)`|\*\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) tokens.push({ kind: "text", text: text.slice(last, m.index) });
    tokens.push(m[1] !== undefined ? { kind: "code", text: m[1] } : { kind: "mark" });
    last = re.lastIndex;
  }
  if (last < text.length) tokens.push({ kind: "text", text: text.slice(last) });

  // 짝이 없는 마지막 **는 글자로 둔다
  const marks = tokens.filter((t) => t.kind === "mark").length;
  let seen = 0;
  let strong = false;
  const out: Inline[] = [];
  for (const t of tokens) {
    let piece: Inline;
    if (t.kind === "mark") {
      seen += 1;
      if (marks % 2 === 0 || seen < marks) {
        strong = !strong;
        continue;
      }
      piece = { kind: "text", text: "**" };
    } else {
      piece = strong ? { ...t, strong: true } : { ...t };
    }
    const prev = out[out.length - 1];
    if (prev && prev.kind === "text" && piece.kind === "text" && prev.strong === piece.strong) prev.text += piece.text;
    else out.push(piece);
  }
  return out;
}

export function parseExplanation(source: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let items: string[] | null = null;

  const flush = () => {
    if (para.length) blocks.push({ kind: "p", inlines: parseInline(para.join(" ")) });
    if (items) blocks.push({ kind: "ul", items: items.map(parseInline) });
    para = [];
    items = null;
  };

  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
    } else if (BULLET.test(raw)) {
      if (para.length) flush();
      (items ??= []).push(line.replace(BULLET, ""));
    } else if (items) {
      // 목록 항목이 다음 줄로 이어진 경우
      items[items.length - 1] += " " + line;
    } else {
      para.push(line);
    }
  }
  flush();
  return blocks;
}

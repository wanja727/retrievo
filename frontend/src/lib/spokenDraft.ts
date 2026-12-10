/*
 * 말로 답하는 동안의 글과, 그 글을 고치는 상태.
 * 음성 인식은 틀릴 수 있어서 말한 글을 손쉽게 고칠 수 있어야 한다 (2026-12-10):
 * - 틀린 낱말을 누르면 고른 것이 되고, 다시 말하면 그 낱말이 새로 말한 것으로 바뀐다. 누르자마자 지우지 않는 것은 잘못 눌렀을 때 글이 사라지지 않게 하려는 것이다
 * - 고친 뒤에는 말이 들어갈 자리가 맨 끝으로 돌아간다. 중간에 남아 있으면 이어서 말한 답이 문장 한가운데에 끼어든다
 * - 방금 말한 것은 통째로 지울 수 있다. 낱말을 바꿔 말한 것을 지우면 그 자리가 비고, 다음에 말한 것이 거기에 들어간다
 * 자리는 모두 글(text)에서의 글자 위치다. 손으로 글을 고치면 위치가 어긋나므로 고치는 상태를 비운다.
 */

export interface Range {
  start: number;
  end: number;
}

/** 말한 것이 들어갈 자리: 맨 끝, 글 중간의 빈 자리, 바꿀 낱말 */
type Target = { kind: "end" } | { kind: "caret"; at: number } | { kind: "word"; range: Range };

export interface SpokenDraft {
  text: string;
  /** 고른 낱말. 다음에 말한 것으로 바뀐다 */
  selection: Range | null;
  /** 낱말을 고르지 않았을 때 말이 들어갈 자리. null이면 맨 끝 */
  caret: number | null;
  /**
   * 지금 들리고 있는 말이 들어가기로 정해진 자리.
   * 말하는 도중에 다른 낱말을 골라도 이미 들리던 말은 처음 자리에 들어가고, 고른 낱말은 다음 말부터 바뀐다
   */
  target: Target | null;
  /** 말해서 들어간 덩어리들의 자리. 뒤에 있는 것이 나중에 말한 것이다 */
  spoken: Range[];
}

export type SpokenAction =
  /** 손으로 글을 고쳤다 */
  | { type: "typed"; text: string }
  /** 낱말을 눌렀다. 고른 낱말을 다시 누르면 풀린다 */
  | { type: "select"; range: Range }
  /** 고른 낱말을 푼다 */
  | { type: "release" }
  /** 고른 낱말을 지운다 */
  | { type: "delete" }
  /** 말이 들리기 시작했다 */
  | { type: "hear" }
  /** 듣던 말이 글이 되지 않고 끝났다 */
  | { type: "quiet" }
  /** 말한 것이 글로 확정됐다 */
  | { type: "spoken"; text: string }
  /** 방금 말한 것을 지운다 */
  | { type: "undo" };

export const EMPTY_DRAFT: SpokenDraft = { text: "", selection: null, caret: null, target: null, spoken: [] };

/** 기억해 두는 말 덩어리의 수. 이보다 오래된 것은 통째로 지울 수 없다 */
const SPOKEN_LIMIT = 50;

/** 글을 낱말(띄어쓰기로 나뉜 덩어리)의 자리로 나눈다 */
export function wordRanges(text: string): Range[] {
  const ranges: Range[] = [];
  for (const m of text.matchAll(/\S+/g)) ranges.push({ start: m.index, end: m.index + m[0].length });
  return ranges;
}

const same = (a: Range, b: Range) => a.start === b.start && a.end === b.end;

/** 지금 말하면 들어갈 자리 */
export function insertionTarget(draft: SpokenDraft): Target {
  if (draft.target) return draft.target;
  if (draft.selection) return { kind: "word", range: draft.selection };
  if (draft.caret !== null) return { kind: "caret", at: draft.caret };
  return { kind: "end" };
}

const glue = (a: string, b: string) => (a && b && !/\s$/.test(a) && !/^\s/.test(b) ? " " : "");

interface Splice {
  text: string;
  /** 넣은 글의 자리. 넣은 글이 없으면 지운 자리의 한 점 */
  put: Range;
  /** 고치기 전의 자리를 고친 뒤의 자리로 옮긴다. 고친 곳에 삼켜져 남은 것이 없으면 null */
  map: (range: Range) => Range | null;
  /** 고치기 전의 한 점을 고친 뒤의 점으로 옮긴다 */
  point: (at: number) => number;
}

/**
 * 글의 [start, end)를 insert로 바꾼다. 앞뒤 낱말과는 한 칸씩 띄우고, 지워서 생긴 겹친 띄어쓰기는 하나로 줄인다.
 * 줄바꿈은 건드리지 않는다
 */
function splice(text: string, start: number, end: number, insert: string): Splice {
  const left = text.slice(0, start).replace(/[ \t]+$/, "");
  const right = text.slice(end).replace(/^[ \t]+/, "");
  const head = left + glue(left, insert || right);
  const next = head + insert + glue(insert, right) + right;
  const put = insert ? { start: head.length, end: head.length + insert.length } : { start: left.length, end: left.length };
  const rightStart = next.length - right.length;
  const delta = next.length - text.length;

  const mapStart = (p: number) => {
    if (p < start) return Math.min(p, left.length);
    if (p >= end) return Math.max(p + delta, rightStart);
    return insert ? put.start : rightStart;
  };
  const mapEnd = (p: number) => {
    if (p <= start) return Math.min(p, left.length);
    if (p >= end) return Math.max(p + delta, rightStart);
    return insert ? put.end : left.length;
  };
  return {
    text: next,
    put,
    point: (at) => (at > start && at < end ? put.start : mapEnd(at)),
    map: (range) => {
      const moved = { start: mapStart(range.start), end: mapEnd(range.end) };
      return moved.start < moved.end ? moved : null;
    },
  };
}

function mapAll(ranges: Range[], edit: Splice): Range[] {
  return ranges.map(edit.map).filter((r): r is Range => r !== null);
}

/** 글 끝의 자리는 "맨 끝"으로 적는다. 이어서 말하면 늘 끝에 붙어야 하기 때문이다 */
const caretAt = (text: string, at: number) => (at >= text.trimEnd().length ? null : at);

/** 고친 뒤에도 정해 둔 자리가 같은 곳을 가리키게 옮긴다. 바꿀 낱말이 없어졌으면 그 빈 자리에 넣는다 */
function moveTarget(target: Target | null, edit: Splice): Target | null {
  if (!target || target.kind === "end") return target;
  if (target.kind === "word") {
    const range = edit.map(target.range);
    return range ? { kind: "word", range } : { kind: "caret", at: edit.put.start };
  }
  return { kind: "caret", at: edit.point(target.at) };
}

function bounds(text: string, target: Target): Range {
  if (target.kind === "word") return target.range;
  const at = target.kind === "caret" ? Math.min(target.at, text.length) : text.length;
  return { start: at, end: at };
}

export function reduceSpoken(draft: SpokenDraft, action: SpokenAction): SpokenDraft {
  switch (action.type) {
    case "typed":
      return action.text === draft.text ? draft : { ...EMPTY_DRAFT, text: action.text };

    case "select": {
      const { range } = action;
      if (draft.selection && same(draft.selection, range)) return { ...draft, selection: null };
      if (!wordRanges(draft.text).some((w) => same(w, range))) return draft;
      return { ...draft, selection: range, caret: null };
    }

    case "release":
      return draft.selection ? { ...draft, selection: null } : draft;

    case "delete": {
      if (!draft.selection) return draft;
      const edit = splice(draft.text, draft.selection.start, draft.selection.end, "");
      return {
        text: edit.text,
        selection: null,
        caret: null,
        target: moveTarget(draft.target, edit),
        spoken: mapAll(draft.spoken, edit),
      };
    }

    case "hear":
      return draft.target ? draft : { ...draft, target: insertionTarget(draft) };

    case "quiet":
      return draft.target ? { ...draft, target: null } : draft;

    case "spoken": {
      const said = action.text.trim();
      if (!said) return draft.target ? { ...draft, target: null } : draft;
      const target = insertionTarget(draft);
      const at = bounds(draft.text, target);
      const edit = splice(draft.text, at.start, at.end, said);
      // 말하는 동안 다른 낱말을 골랐으면 그 낱말은 다음 말을 기다린다
      const waiting = draft.selection && !(target.kind === "word" && same(target.range, draft.selection));
      return {
        text: edit.text,
        selection: waiting ? edit.map(draft.selection!) : null,
        caret: null,
        target: null,
        spoken: [...mapAll(draft.spoken, edit), edit.put].slice(-SPOKEN_LIMIT),
      };
    }

    case "undo": {
      const last = draft.spoken.at(-1);
      if (!last) return draft;
      const edit = splice(draft.text, last.start, last.end, "");
      return {
        text: edit.text,
        selection: null,
        caret: caretAt(edit.text, edit.put.start),
        target: null,
        spoken: mapAll(draft.spoken.slice(0, -1), edit),
      };
    }
  }
}

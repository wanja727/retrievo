/** 바뀐 문장의 한 조각. changed면 전에서는 지운 말, 후에서는 넣은 말이다 */
export interface DiffPart {
  text: string;
  changed: boolean;
}

/** 낱말과 그 사이의 빈칸을 조각으로 나눈다. 빈칸도 조각이라 다시 이으면 원래 문장이다 */
function tokens(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

/** 이웃한 같은 종류의 조각을 합친다. 바뀐 낱말 사이의 빈칸 하나도 바뀐 쪽에 붙여 한 덩어리로 보이게 한다 */
function merge(parts: DiffPart[]): DiffPart[] {
  const glued = parts.map((p, i) =>
    !p.changed && /^\s+$/.test(p.text) && parts[i - 1]?.changed && parts[i + 1]?.changed ? { ...p, changed: true } : p,
  );
  const out: DiffPart[] = [];
  const push = (part: DiffPart) => {
    if (!part.text) return;
    const last = out[out.length - 1];
    if (last && last.changed === part.changed) last.text += part.text;
    else out.push({ ...part });
  };
  const runs: DiffPart[] = [];
  for (const p of glued) {
    const last = runs[runs.length - 1];
    if (last && last.changed === p.changed) last.text += p.text;
    else runs.push({ ...p });
  }
  // 바뀐 덩어리의 앞뒤 빈칸은 바뀌지 않은 쪽으로 뺀다. 표시가 낱말에만 걸린다
  for (const run of runs) {
    if (!run.changed) {
      push(run);
      continue;
    }
    const [, lead, body, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text) ?? ["", "", run.text, ""];
    push({ text: lead, changed: false });
    push({ text: body, changed: true });
    push({ text: trail, changed: false });
  }
  return out;
}

/**
 * 전과 후의 문장을 낱말 단위로 견준다 (가장 긴 공통 부분열). 운영 화면이 바꾼 문장을 두 칸에 나란히 보여 줄 때 쓴다.
 * 한국어는 조사가 낱말에 붙어 있어서 "요청은"이 "요청에"로 바뀌면 낱말 하나가 통째로 바뀐 것으로 나온다
 */
export function diffWords(before: string, after: string): { before: DiffPart[]; after: DiffPart[] } {
  const a = tokens(before);
  const b = tokens(after);
  // common[i][j]: a[i..]와 b[j..]의 가장 긴 공통 부분열의 길이
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const left: DiffPart[] = [];
  const right: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      left.push({ text: a[i++], changed: false });
      right.push({ text: b[j++], changed: false });
    } else if (j < b.length && (i >= a.length || common[i][j + 1] >= common[i + 1][j])) {
      right.push({ text: b[j++], changed: true });
    } else {
      left.push({ text: a[i++], changed: true });
    }
  }
  return { before: merge(left), after: merge(right) };
}

/*
 * 레슨 본문 자료의 모양. 자료는 dev-lessons의 레슨 YAML이고, scripts/lessons.mjs가 빌드 전에 JSON으로 바꿔 둔다.
 * 칸의 뜻은 dev-lessons docs/lesson-data-format.md에 있다. 칸을 확인하는 일은 그 스크립트가 한다.
 */

/** 레슨 목록의 한 줄 (dev-lessons site/src/content/lessons/*.md 머리말) */
export interface LessonMeta {
  slug: string;
  title: string;
  unit: string;
  order: number;
  summary: string;
  description: string;
  minutes: number;
  /** 마지막으로 고친 날 (YYYY-MM-DD) */
  updated: string;
}

export interface QuizData {
  q: string;
  options: string[];
  /** 정답 보기 번호 (1부터) */
  answer: number;
  explain: string;
}

export interface CodeNote {
  mark: string;
  as?: "code" | "str" | "anno";
  text: string;
}

/** 그림의 상자 하나. 상자는 위에서 아래로(또는 왼쪽에서 오른쪽으로) 화살표로 이어진다 */
export interface FigureNode {
  /** 본문 블록의 mark와 only가 가리키는 이름 */
  key?: string;
  title: string;
  /** 제목 옆의 작은 말 (예: "객체는 아직 0개") */
  tag?: string;
  text?: string;
  /** 코드 글꼴로 적는 줄들 (예: "coffeeService → 객체 하나") */
  rows?: string[];
  /** 다음 상자로 가는 화살표 옆의 말 */
  arrow?: string;
  /** 상자 안에 든 상자들 (한 겹) */
  inside?: FigureNode[];
}
export interface FigureData {
  caption?: string;
  /** right면 넓은 화면에서 가로로 잇는다. 좁은 화면에서는 늘 세로다 */
  dir?: "down" | "right";
  nodes: FigureNode[];
}

/** 직접 해 보기의 실험 하나 */
export interface TryStep {
  name: string;
  /** 임무: 무엇이 고장 났고 무엇을 해내야 하는지 */
  do: string;
  /** 고칠 코드 (codes의 이름) */
  code?: string;
  /** 고치기 전에 돌리면 나오는 실패 메시지. 펼쳐서 보여 준다 */
  symptom?: string;
  /** 접어 두는 힌트. 뒤로 갈수록 답에 가깝다 */
  hints?: string[];
  /** 접어 두는 풀이: 원인과 고치는 법, 고친 코드(codes의 이름), 왜 그런지 */
  result: string;
  answer?: string;
  output?: string;
  why?: string;
}
export interface TryData {
  title: string;
  intro?: string;
  /** 돌릴 테스트 (예: SpringBeansLessonTest.practice). 틀이 실행 명령을 만든다 */
  test: string;
  /** 고칠 파일. 저장소 맨 위에서 본 경로 */
  file: string;
  /** DB 같은 컨테이너를 띄우는 테스트면 true. JDK로 돌릴 때도 Docker가 필요하다고 알린다 */
  docker?: boolean;
  /** 고칠 곳을 [[ ]]로 표시한 코드 (codes의 이름) */
  code?: string;
  steps: TryStep[];
}

/** 본문 블록. 블록 하나는 칸 하나짜리 객체다: { p: "..." }, { code: "이름", notes: [...] } ... */
export interface Block {
  p?: string;
  muted?: string;
  h3?: string;
  ol?: string[];
  ul?: string[];
  code?: string;
  notes?: CodeNote[];
  /** 앞에서 이미 본 코드나 그림을 다시 보여 주는 블록. 위에 "앞에서 본 코드", "앞에서 본 그림" 표시가 붙는다 */
  again?: boolean;
  /** 그림 (figures의 이름). mark는 강조할 상자, only는 보여 줄 상자의 key들 */
  figure?: string;
  mark?: string[];
  only?: string[];
  /** 직접 해 보기 */
  try?: TryData;
  prewrap?: string;
  table?: { head: string[]; rows: string[][] };
  callout?: string;
  more?: { summary: string; body: Block[] };
  ci?: { key: string; label?: string; source?: string; code?: string };
  quiz?: QuizData;
  next?: string;
  widget?: WidgetConfig;
}

/* 공통 위젯의 장면 (dev-lessons docs/lesson-data-format.md "위젯") */
export interface KV {
  k: string;
  v: string | number;
  mark?: string;
}
export interface DuoCell {
  label: string;
  state?: string;
  text?: string;
  rows?: KV[];
}
export type LogEntry = string | { note: string };
export interface Phase {
  title: string;
  count: string | number;
  log: LogEntry[];
}
export interface Gantt {
  total: number;
  rows: { label: string; bars: { kind: string; from: number; to: number }[] }[];
  axis: string[];
}
export interface SideItem {
  name: string;
  note?: string;
  mark?: string;
  tag?: string;
}
export interface SideScene {
  marks?: SideItem[];
  add?: SideItem[];
  result?: KV[];
}
export interface TimelineEvent {
  dir?: "left" | "right";
  title: string;
  text?: string;
  note?: string;
}
export interface Scene {
  duo?: DuoCell[];
  phases?: Phase[];
  log?: LogEntry[];
  gantt?: Gantt;
  sides?: (SideScene | null)[];
  verdict?: string;
}
export interface WidgetConfig {
  kind: "classify" | "toggle" | "steps" | "compare" | "timeline" | "custom";
  /** custom: lesson-widgets 아래 이름 (예: jpa-n-plus-1/QuerySim) */
  name?: string;
  layout?: string[];
  selector?: { label: string; options: { value: string; label: string }[] };
  legend?: { kind: string; label: string }[];
  sides?: { label: string; items: SideItem[] }[];
  lanes?: string[];
  initial?: Scene;
  scenes?: Record<string, Scene>;
  run?: { label: string };
  scenarios?: Record<string, StepData[]>;
  buttons?: "each";
  categories?: string[];
  items?: { text: string; answer: number; explain: string }[];
}

/** steps와 timeline의 한 단계. log는 한 줄을 덧붙인다 */
export interface StepData {
  label?: string;
  duo?: DuoCell[];
  sides?: (SideScene | null)[];
  verdict?: string;
  log?: LogEntry;
  event?: TimelineEvent;
}

export interface LessonQuestion {
  id: string;
  title: string;
  conclusion: { lead: string; sub?: string; subList?: string[] };
  body: Block[];
  /** 보지 않고 답하기의 모범 답 */
  recall: string;
}

export interface LessonPageData {
  title: string;
  description: string;
  unit: string;
  minutes: number;
  prerequisites: { slug: string; title: string }[];
  assume: string;
  intro?: string[];
  codes: Record<string, string>;
  figures: Record<string, FigureData>;
  links: Record<string, string>;
  predict: {
    title: string;
    text: string;
    code?: string;
    label: string;
    options: { value: string; label: string }[];
    answer: string;
    storageKey: string;
    /** 예측이 틀렸을 때의 글. {value}, {label}을 고른 것으로 바꾼다 */
    wrong: string;
    /** 예측을 고른 자리에서 바로 보여 주는 해설. 없으면 본문에서 답을 밝히는 문단을 대신 보여 준다 */
    explain?: string;
  };
  questions: LessonQuestion[];
  practice?: { title?: string; body: Block[] };
  interview: { question: string; model: { label: string; text: string }[] };
  verified: string;
  footer: string;
}

/** 본문의 구역 하나: 진행 표시가 "지금 읽는 곳"을 보여 줄 때 쓴다 */
export interface SectionMark {
  id: string;
  label: string;
}

export function sectionMarks(page: LessonPageData): SectionMark[] {
  const n = page.questions.length;
  return [
    { id: "predict", label: "예측" },
    ...page.questions.map((q, i) => ({ id: q.id, label: `질문 ${i + 1} / ${n}` })),
    ...(page.practice ? [{ id: "practice", label: "실무에서는" }] : []),
    { id: "recall", label: "마무리" },
  ];
}

/** 찾아보기 카드가 가리키는 곳: 레슨의 한 질문(q1...)이나 실무에서는 구역 */
export interface TermPlace {
  slug: string;
  at: string;
  /** 레슨 제목 */
  lesson: string;
  /** "질문 2", "실무에서는" */
  where: string;
  /** 그 질문의 제목 */
  title: string;
}

/** 찾아보기 카드 (dev-lessons site/src/content/terms를 scripts/lessons.mjs가 풀어 둔다) */
export interface TermCard {
  key: string;
  name: string;
  aliases: string[];
  /** 짧은 요약. **굵게**, `코드`를 쓴다 */
  summary: string;
  /** 아직 검수하지 않은 카드 */
  draft: boolean;
  main: TermPlace;
  also: TermPlace[];
}

export interface TermsData {
  /** 카드가 있는 과정 이름들 (예: "JPA") */
  units: string;
  cards: TermCard[];
}

import { serviceDate } from "../schedule";
import type { QuestionCard } from "./types";

/*
 * 목 API의 카드 복습 카드 (예시). 실제로는 백엔드가 배운 핵심 질문에서 고른다.
 * 장수 고르기(10장, 전부)와 과정 고르기를 볼 수 있게 열 장 넘게 둔다.
 */

type Row = [unit: string, lessonKey: string, lessonTitle: string, anchor: string, text: string, points: string[], modelAnswer: string, weak?: boolean];

const rows: Row[] = [
  // JPA 과정의 카드는 빈칸 문장(mockBlanks)이 있어 뒷면에 그 줄을 보인다
  [
    "JPA",
    "jpa-persistence-context",
    "영속성 컨텍스트",
    "q3",
    "persist한 엔티티의 INSERT는 언제, 어떤 순서로 나가나요?",
    [
      "바로 나가지 않고 모아 두었다가 flush할 때 한꺼번에 나가요 (쓰기 지연. 보통 트랜잭션 커밋 직전이에요)",
      "순서는 코드에 적은 순서가 아니라 INSERT, UPDATE, DELETE 순서예요",
    ],
    "바로 나가지 않고 모아 두었다가, flush할 때 한꺼번에 나갑니다. 보통 트랜잭션이 커밋되기 직전입니다. 순서는 코드에 적은 순서가 아니라 INSERT, UPDATE, DELETE 순서입니다.",
  ],
  [
    "JPA",
    "jpa-persistence-context",
    "영속성 컨텍스트",
    "q4",
    "save()를 부르지 않았는데 왜 UPDATE가 나가나요?",
    [
      "찍어 둔 스냅샷과 지금 값을 비교해요 (스냅샷은 조회할 때 찍어 두고, 비교는 flush할 때 해요)",
      "값이 바뀐 엔티티는 JPA가 UPDATE를 직접 만들어 보내요 (변경 감지)",
    ],
    "JPA가 조회할 때 찍어 둔 스냅샷과 flush할 때의 값을 비교해서, 바뀐 엔티티의 UPDATE를 직접 만들어 보내기 때문입니다. 이것을 변경 감지라고 합니다.",
    true,
  ],
  [
    "JPA",
    "jpa-n-plus-1",
    "JPA N+1 문제",
    "q2",
    "EAGER로 바꾸면 왜 해결되지 않나요?",
    [
      "EAGER는 연관을 가져오는 시점만 앞당겨요",
      "연관을 엔티티마다 따로 조회하는 방식은 그대로라 쿼리 수가 줄지 않아요 (join으로 바뀌지 않아요)",
    ],
    "EAGER는 연관을 가져오는 시점만 앞당기기 때문입니다. 연관을 엔티티마다 따로 조회하는 방식은 그대로라 쿼리 수가 줄지 않습니다.",
    true,
  ],
  [
    "JPA",
    "jpa-bulk-update",
    "벌크 연산과 영속성 컨텍스트",
    "q4",
    "벌크 연산에서 빠지는 것은 무엇인가요?",
    ["빠지는 것은 `@Version`이 오르는 것, 엔티티 콜백(`@PreUpdate`)이 불리는 것, 벌크 DELETE에서 cascade를 따르는 것이에요 (둘 이상 말하면 돼요)"],
    "엔티티를 거치지 않으니 엔티티에 걸어 둔 동작이 빠집니다. `@Version`이 오르지 않고, `@PreUpdate` 같은 콜백이 불리지 않고, 벌크 DELETE는 cascade를 따르지 않습니다.",
  ],
  // 빈칸을 적어 두지 않은 JPA 질문. 뒷면에 포인트를 보인다
  [
    "JPA",
    "cascade-orphan",
    "cascade와 orphanRemoval",
    "q2",
    "부모를 지우면 자식은 어떻게 되나요?",
    [
      "cascade REMOVE가 없으면 자식이 남은 부모는 지워지지 않아요 (외래 키 제약이 막아서 삭제가 실패해요)",
      "cascade REMOVE가 있으면 자식도 함께 지워져요 (자식을 먼저 지운 뒤 부모를 지워요)",
    ],
    "cascade REMOVE가 없으면 자식이 남은 부모는 지울 수 없습니다. 외래 키 제약이 막기 때문입니다. cascade REMOVE를 붙이면 자식을 먼저 지운 뒤 부모를 지웁니다.",
  ],
  [
    "Spring",
    "transactional-proxy",
    "@Transactional 자기 호출",
    "q1",
    "@Transactional은 어떻게 트랜잭션을 걸어 주나요?",
    ["스프링이 빈을 감싼 프록시를 만들고, 프록시가 메서드 앞뒤로 트랜잭션을 시작하고 끝내요"],
    "스프링이 빈을 감싼 프록시를 만들어 대신 주입합니다. 호출이 프록시를 거칠 때 트랜잭션을 시작하고, 메서드가 끝나면 커밋하거나 롤백합니다.",
  ],
  [
    "Spring",
    "transactional-proxy",
    "@Transactional 자기 호출",
    "q2",
    "같은 클래스 안에서 부르면 왜 트랜잭션이 걸리지 않나요?",
    ["this로 부르는 호출은 프록시를 거치지 않아요"],
    "같은 클래스 안의 호출은 this를 통해 원본 객체의 메서드를 바로 부릅니다. 프록시를 거치지 않으니 트랜잭션을 시작하는 코드도 실행되지 않습니다.",
    true,
  ],
  [
    "Spring",
    "spring-di",
    "의존성 주입과 빈 생명주기",
    "q1",
    "생성자 주입을 권하는 이유는 무엇인가요?",
    [
      "필요한 의존성이 빠진 채로 객체가 만들어지지 않아요",
      "필드를 final로 둘 수 있어 만든 뒤에 바뀌지 않아요",
    ],
    "생성자 주입은 의존성이 빠지면 객체를 만들 수 없어서 누락을 바로 알 수 있습니다. 필드를 final로 둘 수 있어 만든 뒤에 바뀌지도 않습니다.",
  ],
  [
    "DB",
    "isolation-level",
    "격리 수준과 팬텀 리드",
    "q1",
    "REPEATABLE READ는 무엇을 막고 무엇을 막지 못하나요?",
    [
      "같은 행을 다시 읽었을 때 값이 달라지는 것(반복 불가능 읽기)을 막아요",
      "SQL 표준으로는 팬텀 리드를 막지 못해요",
    ],
    "같은 행을 다시 읽어도 값이 달라지지 않게 막습니다. 다만 SQL 표준으로는 조건에 맞는 새 행이 끼어드는 팬텀 리드까지는 막지 못합니다.",
  ],
  [
    "DB",
    "db-index",
    "인덱스와 실행 계획",
    "q1",
    "인덱스를 걸었는데도 쓰이지 않는 경우는 언제인가요?",
    [
      "인덱스 칼럼을 함수나 계산으로 감싸면 쓰이지 않아요",
      "읽을 행이 너무 많으면 전체를 훑는 편이 빨라서 쓰지 않아요",
    ],
    "인덱스 칼럼을 함수나 계산으로 감싸면 정렬된 값을 쓸 수 없어 인덱스를 타지 않습니다. 조건에 맞는 행이 너무 많을 때도 옵티마이저가 전체 스캔을 고릅니다.",
  ],
  [
    "DB",
    "deadlock",
    "교착 상태",
    "q1",
    "교착 상태는 어떻게 생기고 어떻게 줄이나요?",
    [
      "두 트랜잭션이 서로가 잡은 잠금을 기다릴 때 생겨요",
      "잠금을 잡는 순서를 같게 맞추면 줄어요",
    ],
    "두 트랜잭션이 서로가 잡은 잠금을 기다리면서 둘 다 나아가지 못하는 상태입니다. 여러 행을 잠글 때 늘 같은 순서로 잠그면 서로 엇갈려 기다리는 일이 줄어듭니다.",
  ],
  [
    "네트워크",
    "http-cache",
    "HTTP 캐시",
    "q1",
    "ETag로 하는 조건부 요청은 어떻게 동작하나요?",
    [
      "브라우저가 가진 ETag를 If-None-Match로 보내요",
      "바뀌지 않았으면 서버는 본문 없이 304를 돌려줘요",
    ],
    "브라우저가 저장해 둔 ETag를 If-None-Match 헤더에 담아 보냅니다. 서버는 값이 같으면 본문 없이 304를 돌려주고, 브라우저는 가진 사본을 그대로 씁니다.",
  ],
  [
    "네트워크",
    "tcp-handshake",
    "TCP 연결",
    "q1",
    "TCP는 왜 세 번 주고받고 나서 연결하나요?",
    ["양쪽이 서로 보내고 받을 수 있는지와 시작 순서 번호를 확인하려고요"],
    "양쪽이 모두 보내고 받을 수 있는지 확인하고, 서로의 시작 순서 번호를 맞추기 위해서입니다. 두 번만으로는 서버가 자기 응답이 닿았는지 알 수 없습니다.",
  ],
  [
    "Java",
    "java-gc",
    "GC와 메모리 영역",
    "q1",
    "힙을 젊은 영역과 늙은 영역으로 나누는 이유는 무엇인가요?",
    ["대부분의 객체는 금방 쓸모없어져서, 젊은 영역만 자주 치우면 적은 비용으로 많이 비워요"],
    "대부분의 객체는 만들어지고 금방 쓸모없어집니다. 그래서 새 객체가 모이는 젊은 영역만 자주 치우면 적은 비용으로 많은 메모리를 되찾습니다.",
  ],
];

/** 빈칸 문장. dev-lessons의 실제 blanks와 같은 글이다. 카드 뒷면에 빈칸 없이 보인다. 없는 카드는 포인트를 보인다 */
const mockBlanks: Record<string, string[]> = {
  "cascade-orphan/q2": ["cascade `REMOVE`가 없으면 {외래 키|외래키|FK|포린 키|foreign key} 제약이 삭제를 막아요", "cascade `REMOVE`가 있으면 자식을 {먼저|우선|앞서} 지워요 (그 뒤에 부모를 지워요)"],
  "jpa-bulk-update/q4": ["낙관적 락에 쓰는 {`@Version`|버전}이 오르지 않아요", "엔티티 {콜백|callback|콜백 메서드}이 불리지 않아요 (`@PreUpdate` 같은 것)", "벌크 DELETE는 {cascade|캐스케이드|캐스캐이드}를 따르지 않아요"],
  "jpa-n-plus-1/q2": ["EAGER는 연관을 가져오는 {시점|때|타이밍|시기}만 앞당겨요", "따로 조회하는 방식은 그대로라 {쿼리 수|쿼리|쿼리 개수|쿼리 횟수|SQL 수}가 줄지 않아요 (join으로 바뀌지 않아요)"],
  "jpa-persistence-context/q3": ["INSERT는 모아 두었다가 {flush|플러시|플러쉬|커밋|commit}할 때 한꺼번에 나가요 (쓰기 지연. 보통 트랜잭션 커밋 직전이에요)", "순서는 INSERT, {UPDATE|업데이트|수정}, {DELETE|딜리트|삭제}예요 (코드에 적은 순서가 아니에요)"],
  "jpa-persistence-context/q4": ["조회할 때 찍어 둔 {스냅샷|스냅숏|스냅샵|snapshot}과 지금 값을 비교해요 (비교는 flush할 때 해요)", "값이 다르면 JPA가 쿼리를 직접 만드는 것이 {변경 감지|더티 체킹|dirty checking}예요"],
};

/** 레슨마다 배운 날을 다르게 둔다: 목록의 뒤쪽 레슨일수록 최근에 배웠다 */
const mockLessons = [...new Set(rows.map((row) => row[1]))];

export const mockCards: QuestionCard[] = rows.map(([unit, lessonKey, lessonTitle, anchor, text, points, modelAnswer, weak], i) => ({
  coreQuestionId: 501 + i,
  unit,
  lessonKey,
  lessonTitle,
  anchor,
  text,
  points,
  blanks: mockBlanks[`${lessonKey}/${anchor}`] ?? null,
  modelAnswer,
  weak: weak ?? false,
  marked: false,
  missedOn: weak ? serviceDate(-(1 + (i % 5))) : null,
  learnedOn: serviceDate(-2 - 4 * (mockLessons.length - 1 - mockLessons.indexOf(lessonKey))),
}));

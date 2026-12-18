/*
 * 관리자 테스트 화면(/admin/test)에 늘어놓는 "화면과 상태"의 목록. 기능이 늘어도 한곳에서 눌러 볼 수 있게 한다.
 * 화면이나 주소로 고를 수 있는 상태가 새로 생기면 여기에 한 줄을 더한다.
 *
 * mockOnly: 목 API로 띄웠을 때만 그 상태가 된다 (lib/api/mock.ts와 lib/push.ts가 주소의 값을 읽는다).
 * 운영에서는 진짜 계정의 상태가 그대로 나오므로 링크로 열지 않는다
 */

export interface TestScreen {
  label: string;
  href: string;
  /** 무엇을 보면 되는지 */
  check: string;
  mockOnly?: boolean;
}

export interface TestGroup {
  title: string;
  screens: TestScreen[];
}

/** 예시로 여는 레슨 */
const LESSON = "/lessons/jpa-n-plus-1";

export const TEST_GROUPS: TestGroup[] = [
  {
    title: "오늘과 복습",
    screens: [
      {
        label: "오늘",
        href: "/",
        check: "오늘 복습할 질문 수, 처음 온 사람의 안내, 연속 학습 줄의 표시(다 한 날은 체크, 조금 한 날은 옅은 원), 이번 주 막대가 레슨과 복습으로 나뉘는지",
      },
      {
        label: "서비스 소개 (로그인 전의 첫 화면)",
        href: "/?guest",
        check: "첫머리의 문제에서 보기를 고르고 답을 내면 판정과 해설이 열리는지, 머리줄의 메뉴가 그 구역으로 내려가는지, 과정과 자주 묻는 질문이 펼쳐지는지, 375px과 1280px에서 잘리지 않는지",
        mockOnly: true,
      },
      {
        label: "오늘 복습",
        href: "/check",
        check: "빈칸을 채우면 줄마다의 판정과 다음 복습 날이 나오는지, 아래의 힌트 버튼이 커서가 있는 칸의 초성, 첫 글자, 정답을 차례로 보이는지, 첫 힌트만 본 줄은 통과이고 더 본 줄(마지막 복습은 힌트를 본 줄)은 놓친 것으로 남는지, 폰에서 자판 위에 버튼이 보이는지. 질문을 다 답하면 적용 문제를 권하는 화면이 나오고, 문제 위에 핵심 질문이 보이고, 건너뛸 수 있는지",
      },
      {
        label: "오늘 복습 (하루 한도를 넘긴 질문이 있음)",
        href: "/check?later",
        check: "두 개를 답하면 마친 화면에 '오늘 다 묻지 못한 2개는 내일로 넘겼어요'와 '2개 더 하기'가 나오는지, 누르면 넘긴 질문을 이어서 묻는지, 놓친 질문이 있으면 '놓친 질문을 카드로 더 넘겨 보기' 줄이 나오는지",
        mockOnly: true,
      },
      {
        label: "오늘 (학습량 바꾸기)",
        href: "/",
        check: "오늘 할 일의 '학습량 바꾸기'를 누르면 시트가 열리는지, 열심히나 자유 설정을 고르고 저장하면 '새 레슨 2개'처럼 바뀌는지, 자유 설정의 빼기와 더하기가 3~5개 안에서만 움직이는지",
      },
      {
        label: "기록",
        href: "/report",
        check: "학습한 날의 월간과 연간 바꾸기(연간에서 달을 누르면 그 달로), 달력의 달 넘기기, 학습한 양과 시간의 막대, 기억 곡선, 과정별 기억률, 레슨이나 복습 화면에 1분 넘게 머문 뒤 달력 요약에 학습한 시간이 나오는지, 달력의 날을 누르면 그날 학습한 양과 시간이 나오는지",
      },
    ],
  },
  {
    title: "레슨",
    screens: [
      { label: "레슨 목록", href: "/lessons", check: "과정별 레슨, 진행 상태, 찾아보기 칸" },
      { label: "레슨 본문", href: LESSON, check: "본문, 위젯, 맨 아래의 '문제로 확인하기'" },
      {
        label: "레슨 본문 (로그인 전)",
        href: `${LESSON}?guest`,
        check: "로그인 없이 문제 풀기, 두 번째 레슨부터 아래의 가입 권유 띠, 다 풀면 로그인 권유",
        mockOnly: true,
      },
      {
        label: "레슨 완료 (로그인 전에 푼 결과를 이어받음)",
        href: `${LESSON}?done=3-2`,
        check: "'이어받았어요' 문구, 다음 복습 날 안내, 알림 권유",
      },
      { label: "찾아보기", href: "/terms", check: "용어 카드 목록과 검색" },
      { label: "찾아보기 (검색어 있음)", href: "/terms?q=persist", check: "검색 결과와 주소의 q 값" },
    ],
  },
  {
    title: "카드 복습",
    screens: [
      { label: "카드 복습", href: "/cards", check: "과정과 장수 고르기, 앞면은 질문만, 뒤집으면 빈칸 문장의 줄(없으면 포인트)과 모범 답, 화살표로 넘기기와 다시 볼 카드 표시" },
      { label: "카드 복습 (배운 것이 없음)", href: "/cards?empty", check: "카드가 없을 때의 안내", mockOnly: true },
    ],
  },
  {
    title: "면접 대비",
    screens: [
      { label: "면접 대비 (들어가는 길을 숨겨 둠, 주소로만 열림)", href: "/interview", check: "과정과 질문 수 고르기, 말이나 글로 답하면 포인트별 채점, 마친 화면. 듣는 동안 낱말을 누르고 다시 말하면 바뀌는지, 방금 말한 것 지우기. 다음 복습 날이 바뀌지 않는지" },
      { label: "면접 대비 (배운 것이 없음)", href: "/interview?empty", check: "질문이 없을 때의 안내", mockOnly: true },
    ],
  },
  {
    title: "의견 보내기",
    screens: [
      { label: "레슨 본문의 의견 보내기", href: LESSON, check: "구역과 확인 문제 아래 오른쪽의 '의견 보내기'를 누르면 그 자리에서 적는 칸이 펼쳐지는지, 갈래를 고르지 않아도 보내지는지, 보낸 뒤 고맙다는 말로 바뀌는지" },
      { label: "본문의 글을 골라 의견 보내기", href: LESSON, check: "본문의 문장을 끌어서 고르면 고른 글 아래에 '의견 보내기'가 뜨는지, 누르면 화면 아래에 패널이 열리고 고른 글이 인용되는지, 패널이 본문을 흐리게 가리지 않는지, 폰에서 키보드가 올라와도 패널이 보이는지, 폰에서 길게 눌러 골랐을 때 복사 메뉴와 겹치지 않는지, 적는 칸에서 고른 글에는 뜨지 않는지" },
      { label: "문제 화면의 의견 보내기", href: "/check", check: "문제 내용 아래의 '이 문제에 의견 보내기'. 답을 내기 전과 낸 뒤 모두 펼쳐지는지, 적는 동안 Enter와 글자 키가 뒤의 문제를 움직이지 않는지, 카드 복습에서는 화살표가 카드를 넘기지 않는지" },
      { label: "해설에서 문제 다시 보기", href: LESSON, check: "'문제로 확인하기'로 보기를 고르는 문제를 풀고, 해설 화면 오른쪽 위의 '문제 다시 보기'를 누르면 문제와 보기가 정답과 내 답 표시와 함께 보이는지, 보기가 눌리지 않는지, '해설로 돌아가기'로 돌아오는지" },
      { label: "복습을 마친 뒤 의견 묻기 (첫 3일)", href: "/check?ask=DAY3", check: "복습을 마친 화면 아래에 질문이 나오는지, 초점이 옮겨 가지 않는지, '괜찮아요'로 닫히는지, 보내면 고맙다는 말로 바뀌는지, 다시 들어오면 묻지 않는지", mockOnly: true },
      { label: "복습을 마친 뒤 의견 묻기 (18일)", href: "/check?ask=DAY18", check: "질문의 말이 다른지", mockOnly: true },
      { label: "나: 의견 보내기", href: "/me/feedback/new", check: "갈래를 고르면 적는 칸이 나오고 갈래마다 안내가 바뀌는지, 갈래를 바꿔도 적은 글이 남는지, 보낸 뒤 '내가 보낸 의견'에 갈래와 함께 보이는지" },
      { label: "내가 보낸 의견", href: "/me/feedback", check: "접힌 카드에 어디에 대한 의견인지와 '답변 대기 중', '답변 완료'가 보이는지, 펼치면 레슨과 질문, 글, '운영자 답변'이 차례로 나오는지, 새로 처리한 의견만 펼쳐져 있는지, 처음 열 때만 '새 소식'이 붙고 '나' 화면의 줄에서도 사라지는지, 레슨 이름을 누르면 그 구역이 열리는지" },
      { label: "관리자: 학습자 의견", href: "/admin/feedback", check: "고칠 곳마다 묶이는지, '작업 요청으로 복사'한 글에 고칠 곳과 그때의 상황이 들어가는지, 답을 적고 상태를 바꾸면 '처리한 의견'으로 옮겨 가고 답이 보이는지, 답을 고칠 수 있는지, 다시 열면 답이 지워지는지, 묶음의 '지금의 문제 열어 보기'가 그 문제를 여는지" },
      { label: "관리자: 콘텐츠 둘러보기", href: "/admin/content", check: "레슨을 펼치면 핵심 질문과 문제가 나오는지, 정답과 해설이 펼쳐지는지, 찾는 칸으로 걸러지는지, '빈칸 채우기', '말로 답하기', '카드', '풀어 보기'가 학습자 화면으로 열리는지, 결과에 '미리보기라 기록하지 않았어요'가 나오고 의견 보내기가 없는지, 닫으면 목록의 그 자리로 돌아오는지" },
    ],
  },
  {
    title: "알림",
    screens: [
      { label: "나: 알림 설정", href: "/me", check: "복습 알림 켜고 끄기, 받는 시각, 시험 알림" },
      { label: "나: 아이폰 (홈 화면에 추가 필요)", href: "/me?push=ios", check: "홈 화면에 추가하라는 안내", mockOnly: true },
      { label: "나: 브라우저에서 막음", href: "/me?push=blocked", check: "막힌 것을 푸는 방법 안내", mockOnly: true },
      { label: "나: 알림을 못 받는 브라우저", href: "/me?push=unsupported", check: "다른 브라우저로 열라는 안내", mockOnly: true },
      {
        label: "레슨 완료: 아이폰의 알림 권유",
        href: `${LESSON}?done=3-2&push=ios`,
        check: "'알림 받기' 대신 홈 화면 추가 안내 카드",
        mockOnly: true,
      },
    ],
  },
  {
    title: "나와 요금제",
    screens: [
      { label: "나", href: "/me", check: "프로필, 알림, 계정. 요금제 항목은 유료 제한을 켠 뒤에만 보임" },
      { label: "요금제 (유료 제한을 켜기 전에는 주소로만 열림)", href: "/me/plans", check: "유료 제한을 켜기 전에는 \"무료\"만 보이고 유료와 결제 이야기가 없는지. 켠 뒤에는 무료와 유료의 차이, 결제 버튼의 상태" },
      { label: "학습 방법 안내", href: "/me/method", check: "간격 복습 설명" },
    ],
  },
  {
    title: "로그인과 약관",
    screens: [
      { label: "로그인", href: "/login", check: "켜 둔 수단의 로그인 버튼, 약관 링크" },
      {
        label: "로그인 (카카오톡 안의 브라우저)",
        href: "/login?inapp=kakaotalk",
        check: "Google 버튼 위에 기본 브라우저에서 이어 간다는 안내가 보이고, 버튼을 누르면 여는 방법과 주소 복사로 바뀌는지",
        mockOnly: true,
      },
      {
        label: "로그인 (밖으로 열 수 없는 앱)",
        href: "/login?inapp=ios",
        check: "처음부터 여는 방법과 주소 복사가 보이는지",
        mockOnly: true,
      },
      { label: "로그인 실패", href: "/login?error", check: "실패 안내 문구" },
      { label: "계정을 지운 뒤", href: "/login?deleted", check: "지웠다는 안내 문구" },
      { label: "계정 삭제 안내", href: "/account-deletion", check: "지우는 방법과 지워지는 것" },
      { label: "이용약관", href: "/legal/terms", check: "본문과 시행일" },
      { label: "개인정보처리방침", href: "/legal/privacy", check: "본문과 시행일" },
    ],
  },
];

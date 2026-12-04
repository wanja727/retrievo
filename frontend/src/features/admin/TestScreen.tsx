import { apiMode } from "@/lib/api";
import { TEST_GROUPS, type TestScreen as Screen } from "@/lib/testScreens";

/**
 * 관리자 테스트 화면 (/admin/test). 앱의 화면과 상태를 한곳에 모아, 고친 뒤에 하나씩 눌러 볼 수 있게 한다.
 * 링크는 새 탭으로 연다: 이 목록을 그대로 두고 여러 화면을 오가며 보려는 것이다.
 * 여기서는 아무것도 바꾸지 않는다. 운영에서는 내 계정의 진짜 상태가 그대로 나온다.
 * 주소로 상태를 고르는 화면(로그인 전, 아이폰의 알림 등)은 목 API로 띄웠을 때만 열린다
 */
export function TestScreen() {
  const mock = apiMode === "mock";
  return (
    <main className="min-h-dvh bg-white">
      <div className="mx-auto max-w-[1200px] px-8 pt-6 pb-12">
        <h1 className="text-[20px] font-semibold tracking-[-0.3px]">화면 테스트</h1>
        <p className="mt-2 max-w-[720px] text-[15px] leading-relaxed text-muted">
          {mock
            ? "목 API로 띄운 화면이에요. 모든 상태를 눌러 볼 수 있고, 데이터는 가짜예요."
            : "운영 화면이에요. 눌러서 여는 화면에는 내 계정의 진짜 기록이 나와요. '목 API에서만'이라고 적힌 상태는 개발 화면(frontend-mock)에서 열어요."}
        </p>
        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {TEST_GROUPS.map((group) => (
            <section key={group.title} className="card px-5 py-4" aria-labelledby={`test-${group.title}`}>
              <h2 id={`test-${group.title}`} className="text-[15px] font-semibold tracking-[-0.2px]">
                {group.title}
              </h2>
              <ul className="mt-2">
                {group.screens.map((screen) => (
                  <Row key={screen.label} screen={screen} mock={mock} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

function Row({ screen, mock }: { screen: Screen; mock: boolean }) {
  const open = mock || !screen.mockOnly;
  return (
    <li className="border-t border-line py-3 first:border-t-0">
      <div className="flex items-baseline justify-between gap-3">
        {open ? (
          <a
            href={screen.href}
            target="_blank"
            rel="noreferrer"
            className="text-[15px] font-medium text-accent-ink underline-offset-4 hover:underline"
          >
            {screen.label}
          </a>
        ) : (
          <span className="text-[15px] font-medium text-soft">{screen.label}</span>
        )}
        <code className="shrink-0 font-mono text-[12px] text-soft">{screen.href}</code>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">
        {screen.check}
        {!open && " (목 API에서만)"}
      </p>
    </li>
  );
}

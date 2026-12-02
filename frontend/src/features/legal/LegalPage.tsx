import Link from "next/link";
import type { ReactNode } from "react";

/** 약관과 처리방침에 쓰는 운영자 정보. 사업자등록을 하면 상호와 실명으로 바꾸고 시행일을 새로 적는다 */
export const OPERATOR = "Retrievo 운영자";
export const CONTACT_EMAIL = "wanja727@gmail.com";

/** 로그인 없이 여는 문서 화면. 스토어와 로그인 화면이 이 주소를 가리킨다 */
export function LegalPage({
  title,
  effective,
  intro,
  children,
}: {
  title: string;
  /** 시행일, 예: "2026년 12월 2일" */
  effective: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="app-frame">
      <article className="px-6 pt-10 pb-12">
        <Link href="/login" className="text-[13px] font-semibold text-accent-ink">
          Retrievo
        </Link>
        <h1 className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.6px]">{title}</h1>
        <p className="mt-1 text-[13px] text-soft">시행일 {effective}</p>
        <div className="mt-4 text-[15px] leading-relaxed text-muted">{intro}</div>
        <div className="mt-2">{children}</div>
        <p className="mt-10 text-[13px] leading-relaxed text-soft">
          문의: {OPERATOR} · <span className="select-all">{CONTACT_EMAIL}</span>
        </p>
      </article>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-[16px] font-semibold tracking-[-0.2px]">{title}</h2>
      <div className="mt-2 space-y-2 text-[15px] leading-relaxed text-ink">{children}</div>
    </section>
  );
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** 위탁 · 국외 이전처럼 항목마다 같은 칸을 가진 정보. 좁은 화면에서도 읽히게 표 대신 카드로 둔다 */
export function FactCard({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <div className="card px-4 py-3">
      <div className="text-[15px] font-semibold">{title}</div>
      <dl className="mt-1.5 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13.5px] leading-relaxed">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-soft">{label}</dt>
            <dd className="text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { BottomActions, PrimaryButton, TextButton } from "@/components/ui/buttons";
import { ArrowRightIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { api, type MyPlan, type PlayConfig } from "@/lib/api";
import { planSummary } from "@/lib/plan";
import { buy, formatPrice, manageSubscriptionsUrl, playService, type PlayItem } from "@/lib/playBilling";
import { useRemote } from "@/lib/useRemote";

type Store = Awaited<ReturnType<typeof playService>>;

interface Loaded {
  plan: MyPlan;
  config: PlayConfig;
  /** Android 앱 안에서만 있다. 일반 브라우저면 null */
  store: Store;
  /** Play가 알려 준 상품. 월, 연, 3개월 패스 순서 */
  items: PlayItem[];
}

const load = async (): Promise<Loaded> => {
  const [plan, config, store] = await Promise.all([api.plan(), api.playConfig(), playService()]);
  if (!config.enabled || !store) return { plan, config, store, items: [] };
  const ids = [config.products.monthly, config.products.yearly, config.products.pass3m];
  const details = await store.getDetails(ids);
  const items = ids.flatMap((id) => details.filter((d) => d.itemId === id));
  return { plan, config, store, items };
};

/** 상품마다 결제 주기와 갱신 여부를 사람이 읽는 말로 */
function itemNote(item: PlayItem, config: PlayConfig): string {
  if (item.itemId === config.products.pass3m) return "3개월 동안 · 자동 결제 없음";
  if (item.subscriptionPeriod === "P1Y" || item.itemId === config.products.yearly) return "1년마다 자동 결제";
  return "매월 자동 결제";
}

/**
 * 요금제와 결제. 결제는 Android 앱(Play 스토어에서 설치한 TWA) 안에서만 열린다.
 * 가격과 상품 이름은 Play가 알려 준 값을 그대로 보여 준다 (지역마다 다르고 앱에 적어 두면 안 된다).
 * 구독 해지와 환불은 Google Play에서 한다. 화면은 그곳으로 가는 길을 늘 보여 준다.
 *
 * 유료 제한을 켜기 전(plan.enforced가 false)에는 모든 기능이 무료라서 지금 요금제만 보이고, 유료로 열리는 것과 결제는
 * 보이지 않는다 (2026-12-15, docs/roadmap.md "요금제"). "나" 화면은 그동안 요금제 항목을 보이지 않아서 이 화면은 주소로만 열린다
 */
export function PlansScreen() {
  const [state, retry] = useRemote(load);
  const [selected, setSelected] = useState<string | null>(null);
  const [plan, setPlan] = useState<MyPlan | null>(null);
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  if (state.status === "error") return <LoadError what="요금제를" message={state.message} onRetry={retry} />;
  const data = state.status === "ready" ? state.data : null;
  const current = plan ?? data?.plan ?? null;
  const choice = selected ?? data?.items[0]?.itemId ?? null;
  /** 유료 요금제가 열려 있는지. 닫혀 있으면 유료와 결제에 관한 것을 그리지 않는다 */
  const paid = current?.enforced === true;

  const purchase = async () => {
    if (!data || !choice) return;
    setBusy("buy");
    setMessage(null);
    try {
      const result = await buy(choice, async (purchaseToken) => {
        setPlan(await api.claimPlayPurchase({ productId: choice, purchaseToken }));
      });
      if (result === "done") setMessage({ tone: "ok", text: "결제를 마쳤어요. 이제 모든 레슨을 복습해요." });
    } catch (e) {
      setMessage({
        tone: "error",
        text: `${e instanceof Error ? e.message : "결제하지 못했어요"}. 결제가 되었다면 '구매 복원'을 눌러 주세요.`,
      });
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!data?.store) return;
    setBusy("restore");
    setMessage(null);
    try {
      const owned = await data.store.listPurchases();
      let latest: MyPlan | null = null;
      for (const p of owned) {
        latest = await api.claimPlayPurchase({ productId: p.itemId, purchaseToken: p.purchaseToken });
      }
      if (latest) setPlan(latest);
      setMessage({ tone: "ok", text: owned.length > 0 ? "구매를 복원했어요." : "복원할 구매가 없어요." });
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "복원하지 못했어요" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="app-frame app-wide narrow">
      <BottomNav active="나" wideOnly />
      <header className="flex h-14 shrink-0 items-center px-3">
        <Link href="/me" aria-label="뒤로" className="flex size-10 items-center justify-center rounded-full text-sub">
          <ArrowRightIcon size={18} className="rotate-180" />
        </Link>
        <h1 className="ml-1 text-[17px] font-semibold tracking-[-0.3px]">요금제</h1>
      </header>

      <section className="hero mx-4 mt-1 px-5 py-5" aria-label="지금 요금제" aria-busy={!current}>
        {current ? (
          <>
            <div className="text-[13px] text-muted">지금 요금제</div>
            <div className="mt-1 text-[22px] font-semibold tracking-[-0.6px]">{planSummary(current).name}</div>
            <p className="mt-1 text-[13px] text-muted">{planSummary(current).note}</p>
          </>
        ) : (
          <div className="h-[76px]" />
        )}
      </section>

      {paid && (
        <section className="mx-4 mt-6" aria-labelledby="paid-title">
          <h2 id="paid-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
            유료로 열리는 것
          </h2>
          <ul className="card space-y-1.5 px-4 py-3 text-[14.5px] leading-relaxed">
            <li>모든 레슨의 질문을 1일, 3일, 7일, 18일 뒤에 다시 물어요</li>
            <li>직접 설명한 답을 AI가 더 많이 채점해요</li>
            <li className="text-soft">레슨 읽기와 당일 문제는 무료로도 모두 쓸 수 있어요</li>
          </ul>
        </section>
      )}

      {paid && (
        <section className="mx-4 mt-6" aria-labelledby="buy-title">
          <h2 id="buy-title" className="px-2 pb-2 text-[13px] font-semibold text-sub">
            결제
          </h2>
          {!data ? (
            <div className="card h-40" aria-busy="true" />
          ) : !data.config.enabled ? (
            <p className="card px-4 py-4 text-[14.5px] text-muted">결제는 정식 출시 때 열려요.</p>
          ) : !data.store ? (
            <p className="card px-4 py-4 text-[14.5px] leading-relaxed text-muted">
              결제는 Google Play에서 설치한 Retrievo 앱에서 할 수 있어요.
            </p>
          ) : data.items.length === 0 ? (
            <p className="card px-4 py-4 text-[14.5px] text-muted">Play에서 상품을 불러오지 못했어요.</p>
          ) : (
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="상품">
              {data.items.map((item) => {
                const on = item.itemId === choice;
                return (
                  <button
                    key={item.itemId}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSelected(item.itemId)}
                    className={`card flex min-h-16 items-center gap-3 px-4 py-3 text-left ${
                      on ? "outline-2 -outline-offset-2 outline-accent" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium">{item.title}</div>
                      <div className="mt-0.5 text-[13px] text-soft">{itemNote(item, data.config)}</div>
                    </div>
                    <div className="shrink-0 text-[15px] font-semibold tabular-nums">{formatPrice(item.price)}</div>
                  </button>
                );
              })}
            </div>
          )}
          {data?.config.enabled && (
            <p className="mt-3 px-2 text-[12.5px] leading-relaxed text-soft">
              구독은 해지할 때까지 같은 주기로 자동 결제돼요. 해지는 Google Play에서 언제든 할 수 있고, 해지해도 결제한
              기간 끝까지 쓸 수 있어요. 결제와 환불은 Google Play의 정책을 따라요.{" "}
              <Link href="/legal/terms" className="underline underline-offset-2">
                이용약관
              </Link>
            </p>
          )}
        </section>
      )}

      {paid && data?.config.enabled && (
        <section className="mx-4 mt-4" aria-label="구독 관리">
          <a
            href={manageSubscriptionsUrl(data.config.packageName)}
            target="_blank"
            rel="noreferrer"
            className="card flex h-14 items-center px-4 text-[15px] font-medium"
          >
            <span className="flex-1">Google Play에서 구독 관리 · 해지</span>
            <ArrowRightIcon size={16} className="-rotate-45 text-faint" />
          </a>
        </section>
      )}

      {paid && data?.store && data.items.length > 0 && (
        <BottomActions enter={false}>
          {message && (
            <p
              role={message.tone === "error" ? "alert" : "status"}
              className={`pb-2 text-center text-[13px] ${message.tone === "error" ? "text-wrong" : "text-muted"}`}
            >
              {message.text}
            </p>
          )}
          <PrimaryButton onClick={purchase} disabled={busy !== null || !choice}>
            {busy === "buy" ? "결제하는 중" : "결제하기"}
          </PrimaryButton>
          <TextButton onClick={restore} disabled={busy !== null}>
            {busy === "restore" ? "복원하는 중" : "구매 복원"}
          </TextButton>
        </BottomActions>
      )}
      {!(paid && data?.store && data.items.length > 0) && <div className="pb-10" />}
    </main>
  );
}

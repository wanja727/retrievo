/*
 * Google Play 결제 (Android 앱 = TWA 안에서만). Digital Goods API로 상품 정보와 보유 구매를 읽고,
 * Payment Request API로 결제 화면을 연다. 결제가 끝나면 구매 토큰을 서버로 보내 확인받는다 (plan/PlayPurchases.java).
 * 일반 브라우저에는 이 API가 없으므로 결제 버튼 대신 앱에서 결제하라고 안내한다.
 * https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing
 */

export const PLAY_BILLING = "https://play.google.com/billing";

/** Play가 알려 주는 상품 정보. price는 이용자 지역의 통화와 가격이다 */
export interface PlayItem {
  itemId: string;
  title: string;
  price: { currency: string; value: string };
  /** 구독의 결제 주기 (ISO 8601, 예: P1M). 일회성 상품은 없다 */
  subscriptionPeriod?: string;
}

/** 이미 가진 구매. 구매를 복원할 때 서버로 다시 보낸다 */
export interface PlayPurchase {
  itemId: string;
  purchaseToken: string;
}

interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<PlayItem[]>;
  listPurchases(): Promise<PlayPurchase[]>;
}

type WithDigitalGoods = Window & {
  getDigitalGoodsService?: (paymentMethod: string) => Promise<DigitalGoodsService>;
};

/** 이 화면이 Play 결제를 쓸 수 있는 Android 앱 안인지. 아니면 null */
export async function playService(): Promise<DigitalGoodsService | null> {
  const w = window as WithDigitalGoods;
  if (typeof w.getDigitalGoodsService !== "function") return null;
  try {
    return await w.getDigitalGoodsService(PLAY_BILLING);
  } catch {
    // Play 스토어에서 설치하지 않았거나 결제를 쓸 수 없는 기기
    return null;
  }
}

/**
 * 결제 화면을 열고, 끝나면 구매 토큰을 돌려준다. 이용자가 닫으면 null.
 * confirm은 서버가 구매를 확인한 뒤 결제 화면을 닫는다. 서버가 실패하면 "fail"로 닫아 이용자에게 알린다
 */
export async function buy(
  itemId: string,
  confirm: (purchaseToken: string) => Promise<void>,
): Promise<"done" | "closed"> {
  const request = new PaymentRequest([{ supportedMethods: PLAY_BILLING, data: { sku: itemId } }], {
    // Play가 실제 가격을 보여 준다. 여기의 금액은 형식상 필요한 값이다
    total: { label: "Retrievo", amount: { currency: "KRW", value: "0" } },
  });
  let response: PaymentResponse;
  try {
    response = await request.show();
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "closed";
    throw e;
  }
  const token = (response.details as { purchaseToken?: string }).purchaseToken;
  if (!token) {
    await response.complete("fail");
    throw new Error("구매 정보를 받지 못했어요");
  }
  try {
    await confirm(token);
    await response.complete("success");
    return "done";
  } catch (e) {
    await response.complete("fail");
    throw e;
  }
}

/** 원 단위 가격을 "4,900원"처럼. 다른 통화는 Intl에 맡긴다 */
export function formatPrice(price: PlayItem["price"]): string {
  const value = Number(price.value);
  if (price.currency === "KRW") return `${value.toLocaleString("ko-KR")}원`;
  return new Intl.NumberFormat("ko-KR", { style: "currency", currency: price.currency }).format(value);
}

/** Play의 구독 관리 화면. 해지는 여기서 한다 */
export function manageSubscriptionsUrl(packageName: string): string {
  return `https://play.google.com/store/account/subscriptions?package=${encodeURIComponent(packageName)}`;
}

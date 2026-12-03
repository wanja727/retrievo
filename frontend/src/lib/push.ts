import { api, apiMode, type PushSubscriptionKeys } from "@/lib/api";
import { keyBytes, supportOf, type BrowserFacts, type ReminderTime } from "./pushSupport";

export { REMINDER_TIMES, timeLabel, timeOf, timeValue, type ReminderTime } from "./pushSupport";

/*
 * 복습 알림 (웹 푸시). 브라우저의 알림 권한과 구독을 다룬다. 서버 쪽은 backend의 reminder 패키지.
 *
 * 지키는 것
 * - 권한 창은 사용자가 "알림 받기"를 눌렀을 때만 띄운다. 화면을 열자마자 묻지 않는다
 * - 한 번 사양하면 다시 권하지 않는다 (DECLINED). "나" 화면에서는 언제든 켤 수 있다
 * - service worker(public/sw.js)는 알림을 켤 때 처음 등록한다. 알림을 쓰지 않는 사람에게는 등록하지 않는다
 * - 목 API로 개발할 때는 브라우저의 권한과 구독을 건드리지 않는다. 주소에 ?push=ios, ?push=blocked,
 *   ?push=unsupported를 붙여 그 상태의 화면을 본다
 */

/**
 * 이 기기에서 알림을 받을 수 있는지.
 * - unsupported: 이 브라우저는 웹 푸시를 지원하지 않는다 (앱 안의 브라우저 등)
 * - needs-install: 아이폰과 아이패드. 홈 화면에 추가한 앱에서만 받을 수 있다 (iOS 16.4 이상)
 * - blocked: 사용자가 브라우저에서 이 사이트의 알림을 막았다. 브라우저 설정에서만 풀 수 있다
 * - off: 받을 수 있지만 이 기기는 구독하지 않았다
 * - on: 이 기기가 구독했다
 */
export type DeviceState = "unsupported" | "needs-install" | "blocked" | "off" | "on";

function bytesKey(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  let raw = "";
  for (const byte of new Uint8Array(buffer)) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const SW_URL = "/sw.js";
const DECLINED = "retrievo.reminder.declined";
const mock = apiMode === "mock";

/** 목 API에서 보는 상태. 이 탭에서 켜고 끈 것을 기억한다 */
let mockOn = false;

function mockState(): DeviceState {
  const forced = new URLSearchParams(window.location.search).get("push");
  if (forced === "ios") return "needs-install";
  if (forced === "blocked") return "blocked";
  if (forced === "unsupported") return "unsupported";
  return mockOn ? "on" : "off";
}

function facts(): BrowserFacts {
  return {
    serviceWorker: "serviceWorker" in navigator,
    pushManager: "PushManager" in window,
    notification: "Notification" in window,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}

async function existingSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(SW_URL);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function deviceState(): Promise<DeviceState> {
  if (mock) return mockState();
  const support = supportOf(facts());
  if (support !== "ok") return support;
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await existingSubscription()) ? "on" : "off";
}

function toKeys(subscription: PushSubscription): PushSubscriptionKeys {
  return {
    endpoint: subscription.endpoint,
    p256dh: bytesKey(subscription.getKey("p256dh")),
    auth: bytesKey(subscription.getKey("auth")),
  };
}

/** 이 기기를 구독시킨다. 서버의 키가 바뀌어 옛 구독이 남아 있으면 새로 구독한다 */
async function subscribeDevice(publicKey: string): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    if (bytesKey(existing.options.applicationServerKey) === bytesKey(keyBytes(publicKey).buffer)) return existing;
    await existing.unsubscribe();
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

/**
 * 알림을 켠다. 버튼을 누른 그 자리에서 불러야 한다: 권한 창은 사용자의 동작 안에서만 뜬다 (Safari).
 * on: 켰다. blocked: 사용자가 막았다(브라우저 설정에서만 풀 수 있다). dismissed: 권한 창을 답하지 않고 닫았다
 */
export async function turnOnReminder(publicKey: string, time: ReminderTime): Promise<"on" | "blocked" | "dismissed"> {
  const { hour, minute } = time;
  if (mock) {
    const state = mockState();
    if (state === "blocked") return "blocked";
    mockOn = true;
    await api.saveReminder({ enabled: true, hour, minute });
    return "on";
  }
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "dismissed";
  await api.addPushSubscription(toKeys(await subscribeDevice(publicKey)));
  await api.saveReminder({ enabled: true, hour, minute });
  return "on";
}

/** 이 기기의 구독을 서버와 브라우저에서 지운다. 로그아웃할 때도 부른다: 남겨 두면 다음 사람에게 내 알림이 간다 */
export async function forgetDevice(): Promise<void> {
  if (mock) {
    mockOn = false;
    return;
  }
  if (supportOf(facts()) !== "ok") return;
  const subscription = await existingSubscription();
  if (!subscription) return;
  await api.removePushSubscription(subscription.endpoint);
  await subscription.unsubscribe();
}

/** 알림을 끈다. 계정의 알림 설정을 끄므로 다른 기기에서도 오지 않는다 */
export async function turnOffReminder({ hour, minute }: ReminderTime): Promise<void> {
  await forgetDevice();
  await api.saveReminder({ enabled: false, hour, minute });
}

/**
 * 이 기기가 구독해 둔 것을 지금 로그인한 사용자의 것으로 서버에 다시 알린다. 탭마다 한 번.
 * 브라우저가 구독을 새로 만들었거나, 로그인이 풀린 뒤 다른 사람이 로그인한 경우를 바로잡는다.
 * 권한을 준 적이 없는 브라우저에서는 아무 요청도 보내지 않는다
 */
export async function syncDevice(): Promise<void> {
  const SYNCED = "retrievo.reminder.synced";
  if (mock || supportOf(facts()) !== "ok" || Notification.permission !== "granted") return;
  if (sessionStorage.getItem(SYNCED)) return;
  const subscription = await existingSubscription();
  if (!subscription) return;
  if (!(await api.session())) return;
  const config = await api.pushConfig();
  if (!config.enabled) return;
  await api.addPushSubscription(toKeys(await subscribeDevice(config.publicKey)));
  sessionStorage.setItem(SYNCED, "1");
}

/** 레슨을 마친 화면의 "내일 알려 드릴까요?"를 사양했는지. 사양하면 다시 권하지 않는다 */
export function offerDeclined(): boolean {
  try {
    return localStorage.getItem(DECLINED) === "1";
  } catch {
    return true;
  }
}

export function declineOffer(): void {
  try {
    localStorage.setItem(DECLINED, "1");
  } catch {
    // 저장하지 못하는 브라우저(개인정보 보호 모드)에서는 이 화면에서만 닫힌다
  }
}

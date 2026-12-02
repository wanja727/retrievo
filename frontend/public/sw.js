/*
 * Retrievo service worker. 복습 알림(웹 푸시)을 받아 보여 주는 일만 한다.
 *
 * - fetch를 가로채지 않고 아무것도 캐시하지 않는다. 배포 뒤에 옛 화면이 남는 문제를 만들지 않으려는 것이다.
 *   오프라인 지원이 필요해지면 그때 따로 정한다
 * - 알림 내용은 서버가 보낸 것을 그대로 쓴다 (backend의 reminder/Reminders.java): { title, body, url }
 * - 이 파일은 빌드를 거치지 않고 그대로 나간다. 브라우저가 바로 읽는 문법만 쓴다
 */

// 새 버전이 오면 기다리지 않고 바로 바꾼다. 캐시가 없어서 옛 버전과 섞일 것이 없다
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let note = {};
  try {
    note = event.data ? event.data.json() : {};
  } catch {
    // 내용을 읽지 못해도 알림은 보여 준다. 보여 주지 않으면 브라우저가 구독을 끊을 수 있다
  }
  event.waitUntil(
    self.registration.showNotification(note.title || "Retrievo", {
      body: note.body || "오늘 꺼낼 질문이 있어요.",
      icon: "/icon/192",
      // 같은 tag의 알림은 하나만 남는다. 며칠 열지 않아도 알림이 쌓이지 않는다
      tag: "review",
      data: { url: note.url || "/check" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/check", self.location.origin);
  // 우리 사이트의 화면만 연다
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        try {
          // 이미 열려 있는 앱이 있으면 그 창을 복습 화면으로 보내고 앞으로 가져온다
          const moved = await client.navigate(target.href);
          await (moved || client).focus();
          return;
        } catch {
          // 이 창은 옮길 수 없다. 다음 창을 보거나 새로 연다
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});

import { useEffect, type RefObject } from "react";

/**
 * 화면 크기나 주소창 위치가 바뀐 뒤 iframe의 터치 위치가 어긋나는 문제를 막는다.
 *
 * 찾아보기(TermsScreen)는 레슨 사이트의 페이지를 띄운다. 다른 사이트의 페이지라 Chrome은 이 iframe을 따로 그리고, 터치가 iframe의 어디에 닿았는지는
 * 브라우저가 기억해 둔 iframe의 화면 위치로 계산한다. 갤럭시 폴드에서 접은 화면(주소창이 아래)으로 연 뒤
 * 펼친 화면(주소창이 위)으로 바꾸면 페이지는 주소창 높이만큼 아래로 내려가는데, 앱의 배치는 그대로라
 * 이 기억이 새로 고쳐지지 않는다. 그래서 터치가 실제로 누른 곳보다 아래에 닿는다.
 *
 * 화면이 바뀌고 나면 iframe을 한 프레임 동안 1px 움직였다 되돌린다. 배치가 바뀌면 Chrome이 iframe의
 * 화면 위치를 다시 계산한다. 주소창이 움직이는 애니메이션이 끝난 뒤에도 한 번 더 한다.
 * 화면 폭이 바뀔 때만 한다. 스크롤로 주소창이 접힐 때도 resize가 오는데, 그때마다 움직이면 본문이 떨린다.
 */
export function useIframeResync(ref: RefObject<HTMLIFrameElement | null>) {
  useEffect(() => {
    const timers: number[] = [];
    let frame = 0;
    let moved: HTMLIFrameElement | null = null;

    const nudge = () => {
      const el = ref.current;
      if (!el) return;
      cancelAnimationFrame(frame);
      el.style.marginTop = "1px";
      moved = el;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          el.style.marginTop = "";
          moved = null;
        });
      });
    };

    let width = window.innerWidth;
    const schedule = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      for (const t of timers) clearTimeout(t);
      timers.length = 0;
      timers.push(window.setTimeout(nudge, 150), window.setTimeout(nudge, 700));
    };

    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("resize", schedule);
      for (const t of timers) clearTimeout(t);
      cancelAnimationFrame(frame);
      if (moved) moved.style.marginTop = "";
    };
  }, [ref]);
}

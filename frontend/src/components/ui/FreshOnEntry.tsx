"use client";

import { Fragment, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * 들어올 때마다 처음 상태로 여는 화면을 감싼다 (오늘 복습, 카드 복습, 면접 대비).
 * cacheComponents를 켜면 Next가 떠난 화면을 지우지 않고 숨겨 두어서(Activity), 닫고 나갔다가 다시 들어와도
 * 풀던 자리와 마친 화면이 그대로 남는다. 한 번 하고 끝나는 연습은 들어올 때마다 새로 시작해야 한다.
 * bfcacheId는 링크를 눌러 새로 들어오면 바뀌고, 브라우저의 뒤로와 앞으로에서는 그대로다:
 * 풀다가 뒤로 갔다 돌아오면 이어서 한다.
 * 오늘 복습은 답할 때마다 서버에 기록하므로, 새로 들어오면 남은 질문부터 다시 받아 온다
 */
export function FreshOnEntry({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}

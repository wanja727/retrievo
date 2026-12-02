"use client";

import type { WidgetConfig } from "@/lib/lessonData";
import { CUSTOM_WIDGETS } from "./custom";
import { CommonWidget } from "./WidgetKit";

/** 위젯 하나. 공통 위젯은 자료로 그리고, kind: custom은 그 레슨만 쓰는 위젯을 넣는다 */
export function Widget({ widget }: { widget: WidgetConfig }) {
  const Custom = widget.kind === "custom" && widget.name ? CUSTOM_WIDGETS[widget.name] : null;
  return <div className="panel">{Custom ? <Custom /> : <CommonWidget cfg={widget} />}</div>;
}

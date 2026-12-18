import type { Metadata } from "next";
import { MyFeedbackScreen } from "@/features/me/MyFeedbackScreen";

export const metadata: Metadata = { title: "내가 보낸 의견 | Retrievo" };

export default function MyFeedbackPage() {
  return <MyFeedbackScreen />;
}

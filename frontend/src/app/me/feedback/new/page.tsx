import type { Metadata } from "next";
import { NewFeedbackScreen } from "@/features/me/NewFeedbackScreen";

export const metadata: Metadata = { title: "의견 보내기 | Retrievo" };

export default function NewFeedbackPage() {
  return <NewFeedbackScreen />;
}

import type { Metadata } from "next";
import { ReviewSession } from "@/features/check/ReviewSession";

export const metadata: Metadata = {
  title: "오늘 복습 | Retrievo",
};

export default function CheckPage() {
  return <ReviewSession />;
}

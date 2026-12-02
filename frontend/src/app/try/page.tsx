import type { Metadata } from "next";
import { TrySession } from "@/features/lessons/TrySession";

export const metadata: Metadata = {
  title: "둘러보기 | Retrievo",
};

export default function TryPage() {
  return <TrySession />;
}

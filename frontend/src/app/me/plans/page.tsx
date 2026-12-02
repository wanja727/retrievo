import type { Metadata } from "next";
import { PlansScreen } from "@/features/me/PlansScreen";

export const metadata: Metadata = {
  title: "요금제 | Retrievo",
};

export default function PlansPage() {
  return <PlansScreen />;
}

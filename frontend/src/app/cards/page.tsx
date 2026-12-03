import type { Metadata } from "next";
import { CardSession } from "@/features/cards/CardSession";

export const metadata: Metadata = {
  title: "카드 복습 | Retrievo",
};

export default function CardsPage() {
  return <CardSession />;
}

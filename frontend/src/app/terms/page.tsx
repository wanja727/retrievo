import type { Metadata } from "next";
import { TermsScreen } from "@/features/lessons/TermsScreen";
import { lessonTerms } from "@/lib/lessonContent";

export const metadata: Metadata = {
  title: "찾아보기 | Retrievo",
};

/** 카드는 빌드 때 dev-lessons에서 가져온다 (scripts/lessons.mjs). 찾기는 브라우저에서 한다 */
export default function TermsPage() {
  const { units, cards } = lessonTerms();
  return <TermsScreen units={units} cards={cards} />;
}

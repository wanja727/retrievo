import type { Metadata } from "next";
import { TermsScreen } from "@/features/lessons/TermsScreen";
import { lessonIndex, lessonTerms } from "@/lib/lessonContent";

export const metadata: Metadata = {
  title: "찾아보기 | Retrievo",
};

/** 카드와 레슨 제목은 빌드 때 dev-lessons에서 가져온다 (scripts/lessons.mjs). 찾기는 브라우저에서 한다 */
export default function TermsPage() {
  const { units, cards } = lessonTerms();
  const lessons = [...lessonIndex()]
    .sort((a, b) => a.order - b.order)
    .map((l) => ({ slug: l.slug, title: l.title, unit: l.unit }));
  return <TermsScreen units={units} cards={cards} lessons={lessons} />;
}

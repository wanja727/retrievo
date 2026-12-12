import type { Metadata } from "next";
import { ReportScreen } from "@/features/report/ReportScreen";
import { lessonReadMinutes } from "@/lib/lessonContent";

export const metadata: Metadata = {
  title: "기록 | Retrievo",
};

export default function ReportPage() {
  return <ReportScreen readMinutes={lessonReadMinutes()} />;
}

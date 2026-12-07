import type { Metadata } from "next";
import { InterviewSession } from "@/features/interview/InterviewSession";

export const metadata: Metadata = {
  title: "면접 대비 | Retrievo",
};

export default function InterviewPage() {
  return <InterviewSession />;
}

import type { Metadata } from "next";
import { FreshOnEntry } from "@/components/ui/FreshOnEntry";
import { InterviewSession } from "@/features/interview/InterviewSession";

export const metadata: Metadata = {
  title: "면접 대비 | Retrievo",
};

export default function InterviewPage() {
  return (
    <FreshOnEntry>
      <InterviewSession />
    </FreshOnEntry>
  );
}

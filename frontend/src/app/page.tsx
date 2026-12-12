import { TodayScreen } from "@/features/today/TodayScreen";
import { lessonReadMinutes } from "@/lib/lessonContent";

export default function TodayPage() {
  return <TodayScreen readMinutes={lessonReadMinutes()} />;
}

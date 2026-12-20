import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import StudentApplicationDetailView from "@/features/student/student-application-detail-view";

export default function StudentApplicationDetailPage({ params }) {
  return (
    <div className="space-y-6">
      <Link
        href="/student/applications"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
      >
        <ArrowLeft size={16} />
        Back to applications
      </Link>

      <StudentApplicationDetailView applicationId={params.id} />
    </div>
  );
}

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import StudentOpeningDetailView from "@/features/student/student-opening-detail-view";

export default function StudentOpeningDetailPage({ params }) {
  return (
    <div className="space-y-6">
      <Link
        href="/student/openings"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
      >
        <ArrowLeft size={16} />
        Back to openings
      </Link>

      <StudentOpeningDetailView openingId={params.id} />
    </div>
  );
}

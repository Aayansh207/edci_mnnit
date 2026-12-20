import StudentNotificationsView from "@/features/student/student-notifications-view";

export default function StudentNotificationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Stay updated on application verifications, shortlists, and interview
          schedules.
        </p>
      </div>

      <StudentNotificationsView />
    </div>
  );
}

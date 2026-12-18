export default function StudentResumesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Resumes
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload resumes, set your default CV, and manage authorized downloads.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Uploaded resumes
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Ready to connect to <code className="text-xs">/api/v1/student/resumes</code>.
        </p>
      </section>
    </div>
  );
}


import Link from "next/link";

export default function Unauthorized() {
  return (
    <main className="grid min-h-screen place-content-center gap-4 bg-slate-50 p-6">
      <h1 className="text-2xl font-semibold">Staff access required</h1>
      <p>Your account does not have permission to open this page.</p>
      <Link href="/" className="text-indigo-700 underline">
        Back to home
      </Link>
    </main>
  );
}

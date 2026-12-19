// One fixed window per Clerk identity and operation class on each app instance.
const windows = new Map();
const period = 60_000;
let sweepAt = 0;

export function retrySeconds(userId, pathname, method, now = Date.now()) {
  const file = pathname === "/api/v1/storage/file" || pathname.startsWith("/api/v1/student/resumes");
  const bulk = pathname.endsWith("/bulk-action");
  if (!file && ["GET", "HEAD", "OPTIONS"].includes(method)) return 0;
  if (now >= sweepAt) {
    for (const [key, entry] of windows) if (entry.end <= now) windows.delete(key);
    sweepAt = now + period;
  }
  const group = bulk ? "bulk" : file ? "files" : "writes";
  const limit = bulk ? 10 : file ? 30 : 60;
  const key = group + ":" + userId;
  let entry = windows.get(key);
  if (!entry || entry.end <= now) {
    entry = { end: now + period, count: 0 };
    windows.set(key, entry);
  }
  entry.count++;
  return entry.count > limit ? Math.ceil((entry.end - now) / 1000) : 0;
}

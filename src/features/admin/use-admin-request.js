import { useCallback, useEffect, useState } from "react";

// Callers memoize the request by its filters or profile ID. Never render a previous
// response under a new query, including while the next effect is starting.
export function useAdminRequest(request, { revalidate = false } = {}) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    if (!blockedUntil) return;
    const timer = setTimeout(() => setBlockedUntil(0), Math.max(0, blockedUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [blockedUntil]);
  useEffect(() => {
    if (!request) {
      setState(null);
      return;
    }
    let controller;
    let retryAt = 0;
    async function refresh() {
      controller?.abort();
      if (revalidate && document.hidden) {
        setState(null);
        return;
      }
      if (Date.now() < retryAt) return;
      controller = new AbortController();
      const { signal } = controller;
      try {
        const data = await request(signal);
        if (!signal.aborted) {
          setBlockedUntil(0);
          setState({ request, attempt, data });
        }
      } catch (error) {
        // Replace the entire page, including any previously selected private data.
        if (!signal.aborted) {
          retryAt = error.retryAt ?? 0;
          setBlockedUntil(retryAt);
          setState({ request, attempt, error });
        }
      }
    }
    refresh();
    if (!revalidate) return () => controller.abort();
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [request, attempt, revalidate]);

  const current = state?.request === request && state?.attempt === attempt;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: Boolean(request) && !current,
    retry: current && state.error && blockedUntil ? undefined : retry,
  };
}

import { useCallback, useEffect, useState } from "react";

// Callers memoize the request by its filters or profile ID. Never render a previous
// response under a new query, including while the next effect is starting.
export function useAdminRequest(request) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    request(signal).then(
      (data) => {
        if (!signal.aborted) setState({ request, attempt, data });
      },
      (error) => {
        if (!signal.aborted) setState({ request, attempt, error });
      },
    );
    return () => controller.abort();
  }, [request, attempt]);

  const current = state?.request === request && state?.attempt === attempt;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: Boolean(request) && !current,
    retry,
  };
}

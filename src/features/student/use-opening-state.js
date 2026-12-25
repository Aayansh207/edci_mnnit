"use client";

import { useEffect, useReducer } from "react";
import { openingState } from "./opening-state";

// Keep an idle page and an already-open confirmation dialog in sync with the deadline.
export function useOpeningState(opening) {
  const [, update] = useReducer((value) => value + 1, 0);
  const state = opening && openingState(opening);
  const deadline = state?.action === "apply" || state?.action === "academics" ? opening.deadline : null;

  useEffect(() => {
    const closesAt = Date.parse(deadline);
    if (!Number.isFinite(closesAt)) return;

    let timer;
    function schedule() {
      const remaining = closesAt - Date.now();
      if (remaining <= 0) {
        update();
        return;
      }
      // Browsers use a signed 32-bit timer, shorter than many application windows.
      timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    return () => clearTimeout(timer);
  }, [deadline]);

  return state;
}

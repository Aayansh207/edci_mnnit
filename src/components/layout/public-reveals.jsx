"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function PublicReveals() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window.IntersectionObserver !== "function") return;

    const items = document.querySelectorAll("main [data-public-reveal]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const { target, isIntersecting, boundingClientRect, rootBounds } = entry;
        if (isIntersecting && target.dataset.publicState === "waiting") {
          target.dataset.publicState = "revealed";
        } else if (!isIntersecting && rootBounds && boundingClientRect.top >= rootBounds.bottom) {
          // Reset below the viewport so scrolling back down can replay the reveal.
          target.dataset.publicState = "waiting";
        }
      }
    }, { rootMargin: "0px 0px -44px 0px" });

    function reset() {
      observer.disconnect();
      for (const item of items) delete item.dataset.publicState;
    }

    function followPreference() {
      reset();
      if (reducedMotion.matches) return;
      for (const item of items) {
        if (item.getBoundingClientRect().top >= window.innerHeight) {
          item.dataset.publicState = "waiting";
        }
        observer.observe(item);
      }
    }

    reducedMotion.addEventListener("change", followPreference);
    followPreference();
    return () => {
      reducedMotion.removeEventListener("change", followPreference);
      reset();
    };
  }, [pathname]);

  return null;
}

"use client";

import { useEffect } from "react";

export default function HomeReveals() {
  useEffect(() => {
    if (typeof window.IntersectionObserver !== "function") return;

    const sections = document.querySelectorAll("#public-home [data-home-reveal]");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-home-entered", "");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px" });

    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return null;
}

"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/components/theme-provider";
import { createCircuitBoard } from "./home-circuits";
import styles from "./home.module.css";

export default function HomeHeroArt() {
  const board = useRef(null);
  const lights = useRef(null);
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = board.current;
    const overlay = lights.current;
    const surface = canvas.parentElement;
    const hero = surface.closest("section");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hover = { x: 0, y: 0, strength: 0 };
    let target = null;
    let stopped = Boolean(navigator.connection?.saveData);
    let visible = true;
    let request = 0;
    let previousFrame = 0;
    let elapsed = 0;
    let slowFrames = 0;
    let draw;

    function frame(now) {
      request = window.requestAnimationFrame(frame);
      const interval = previousFrame ? now - previousFrame : 0;
      if (previousFrame && interval < 1000 / 30 - 2) return;
      previousFrame = now;

      // Keep the last lit frame on devices struggling to sustain the effect.
      slowFrames = interval > 100 ? slowFrames + 1 : 0;
      if (slowFrames >= 12) {
        stopped = true;
        syncPlayback();
        return;
      }
      const delta = Math.min(interval / 1000, 0.08);
      elapsed += delta;
      if (target) {
        const response = 1 - Math.exp(-delta * 18);
        hover.x += (target.x - hover.x) * response;
        hover.y += (target.y - hover.y) * response;
      }
      const fade = 1 - Math.exp(-delta * (target ? 14 : 7));
      hover.strength += ((target ? 1 : 0) - hover.strength) * fade;
      draw(elapsed, hover);
    }

    function syncPlayback() {
      window.cancelAnimationFrame(request);
      previousFrame = 0;
      slowFrames = 0;
      if (draw && visible && !stopped && !reducedMotion.matches && !document.hidden) {
        request = window.requestAnimationFrame(frame);
      } else {
        resetPointer();
        hover.strength = 0;
        draw?.(elapsed);
      }
    }

    function resize() {
      const width = surface.clientWidth;
      const height = surface.clientHeight;
      if (!width || !height) return;
      const mobile = window.matchMedia("(max-width: 767px), (orientation: portrait)").matches;
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 1920 / Math.max(width, height));
      canvas.width = overlay.width = Math.round(width * ratio);
      canvas.height = overlay.height = Math.round(height * ratio);
      draw = createCircuitBoard(canvas, overlay, mobile, theme);
      draw?.(elapsed);
      syncPlayback();
    }

    function move(event) {
      if (event.pointerType !== "mouse" || reducedMotion.matches || stopped) return;
      const bounds = hero.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      // The board is larger than the hero and moves independently of the text.
      const rect = surface.getBoundingClientRect();
      target = {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
      };
      if (hover.strength < 0.02) {
        hover.x = target.x;
        hover.y = target.y;
      }
      // Keep the maximum offset inside the 1.1% overscan on each edge.
      surface.style.transform = `translate(${x * 1.9}%, ${y * 1.9}%)`;
    }

    function resetPointer() {
      target = null;
      surface.style.transform = "";
    }

    const visibility = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncPlayback();
      })
      : null;
    visibility?.observe(hero);
    const size = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    if (size) size.observe(surface);
    else {
      resize();
      window.addEventListener("resize", resize);
    }
    document.addEventListener("visibilitychange", syncPlayback);
    reducedMotion.addEventListener("change", syncPlayback);
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", resetPointer);
    hero.addEventListener("pointercancel", resetPointer);
    window.addEventListener("blur", resetPointer);
    return () => {
      window.cancelAnimationFrame(request);
      visibility?.disconnect();
      size?.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", syncPlayback);
      reducedMotion.removeEventListener("change", syncPlayback);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", resetPointer);
      hero.removeEventListener("pointercancel", resetPointer);
      window.removeEventListener("blur", resetPointer);
    };
  }, [theme]);

  return (
    <div className={styles.art} aria-hidden="true">
      <canvas ref={board} />
      <canvas ref={lights} />
    </div>
  );
}

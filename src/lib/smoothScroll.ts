import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { gsap, ScrollTrigger } from "./gsapSetup";
import { isReducedMotion } from "../hooks/useReducedMotion";

let lenis: Lenis | null = null;
let mql: MediaQueryList | null = null;

function onPrefChange() {
  if (isReducedMotion()) destroySmoothScroll();
  else initSmoothScroll();
}

/** Idempotent. Skipped under reduced motion; tracks OS flips live. */
export function initSmoothScroll() {
  if (lenis || typeof window === "undefined") return;
  if (isReducedMotion()) {
    mql ??= window.matchMedia("(prefers-reduced-motion: reduce)");
    mql.addEventListener("change", onPrefChange);
    return;
  }
  lenis = new Lenis({
    duration: 1.0,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    orientation: "vertical",
    gestureOrientation: "vertical",
    smoothWheel: true,
    touchMultiplier: 1.5,
    wheelMultiplier: 0.95,
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(raf);
  // Absorb transient frame spikes smoothly rather than dropping frames
  gsap.ticker.lagSmoothing(500, 33);
}

function raf(time: number) {
  lenis?.raf(time * 1000);
}

export function destroySmoothScroll() {
  gsap.ticker.remove(raf);
  lenis?.destroy();
  lenis = null;
}

export function stopSmoothScroll() {
  lenis?.stop();
}

export function startSmoothScroll() {
  lenis?.start();
}

/** Re-measure the page. Call after a route swap: Lenis caches its scroll
 *  limit, so navigating from a short page (e.g. /links) to a tall one
 *  would otherwise clamp scrollTo targets to the old limit. */
export function refreshSmoothScroll() {
  lenis?.resize();
}

/** Clearance under the floating navbar island. Matches `scroll-padding-top`
 * on <html> (5.25rem), so a JS-driven jump and a native hash jump — which
 * respects scroll-padding — settle in exactly the same place. */
export const NAV_CLEARANCE = 84;

/** Smooth scroll to a Y offset (falls back to native when Lenis is off). */
export function scrollToY(top: number, immediate = false) {
  if (lenis) {
    lenis.scrollTo(top, { immediate, duration: immediate ? undefined : 0.9 });
    return;
  }
  window.scrollTo({ top, behavior: immediate || isReducedMotion() ? "auto" : "smooth" });
}

export function scrollToTarget(target: string | HTMLElement | number, immediate = false, offset = 0) {
  if (lenis) {
    lenis.scrollTo(target, { offset, immediate, duration: immediate ? undefined : 0.9 });
    return;
  }
  if (typeof target === "number") {
    window.scrollTo({ top: target + offset, behavior: immediate || isReducedMotion() ? "auto" : "smooth" });
  } else {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (el) {
      el.scrollIntoView({ behavior: immediate || isReducedMotion() ? "auto" : "smooth" });
    }
  }
}

declare global {
  interface Window {
    /* debug hooks the in-page console can call (see src/blog/pythonRunner) */
    __scrollToY?: typeof scrollToY;
    __scrollToTarget?: typeof scrollToTarget;
  }
}

if (typeof window !== "undefined") {
  window.__scrollToY = scrollToY;
  window.__scrollToTarget = scrollToTarget;
}


import * as React from "react";
import type { View } from "react-native";

const SHOWCASE_INTERVAL = 6_000;

const getFalse = () => false;
const getTrue = () => true;

function subscribeToMediaQuery(query: string) {
  return (onChange: () => void) => {
    const preference = window.matchMedia(query);
    preference.addEventListener("change", onChange);
    return () => preference.removeEventListener("change", onChange);
  };
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const ACCORDION_LAYOUT = "(min-width: 1101px)";
const subscribeToReducedMotion = subscribeToMediaQuery(REDUCED_MOTION);
const subscribeToAccordionLayout = subscribeToMediaQuery(ACCORDION_LAYOUT);
const getReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;
const getAccordionLayout = () => window.matchMedia(ACCORDION_LAYOUT).matches;

export function useShowcaseReducedMotion() {
  return React.useSyncExternalStore(subscribeToReducedMotion, getReducedMotion, getTrue);
}

export function useShowcaseAccordionLayout() {
  return React.useSyncExternalStore(subscribeToAccordionLayout, getAccordionLayout, getFalse);
}

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function getDocumentVisible() {
  return !document.hidden;
}

export function useShowcaseDocumentVisible() {
  return React.useSyncExternalStore(subscribeToVisibility, getDocumentVisible, getFalse);
}

export function useShowcaseIntersection(
  ref: React.RefObject<View | null>,
  threshold: number,
  enabled = true,
) {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const element = ref.current as unknown as HTMLElement | null;
    if (!enabled || !element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting && entry.intersectionRatio >= threshold);
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, ref, threshold]);

  return enabled && visible;
}

export function useShowcaseRotation(running: boolean, onAdvance: () => void) {
  const fillRef = React.useRef<View>(null);
  const elapsed = React.useRef(0);

  React.useEffect(() => {
    if (!running) return;

    let frame: number;
    let last = performance.now();
    function tick(now: number) {
      elapsed.current += Math.max(0, now - last);
      last = now;
      if (elapsed.current >= SHOWCASE_INTERVAL) {
        elapsed.current = 0;
        onAdvance();
      }
      const fill = fillRef.current as unknown as HTMLElement | null;
      if (fill) fill.style.transform = `scaleX(${elapsed.current / SHOWCASE_INTERVAL})`;
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onAdvance, running]);

  return fillRef;
}

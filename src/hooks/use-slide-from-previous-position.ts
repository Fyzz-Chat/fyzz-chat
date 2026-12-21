import { type RefObject, useLayoutEffect, useRef } from "react";

const SLIDE_MS = 200;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// When `position` changes, the element is drawn at its old spot and slides to the new
// one, instead of jumping there in one frame.
export function useSlideFromPreviousPosition(
  ref: RefObject<HTMLElement | null>,
  position: string
) {
  const previousTop = useRef<number | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per position change by design
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const top = element.getBoundingClientRect().top;
    const from = previousTop.current;
    previousTop.current = top;
    if (from === null || from === top || prefersReducedMotion()) return;

    element.animate(
      [{ transform: `translateY(${from - top}px)` }, { transform: "none" }],
      { duration: SLIDE_MS, easing: "ease-out" }
    );
  }, [position]);
}

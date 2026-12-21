import { type RefObject, useLayoutEffect, useRef } from "react";

const SLIDE_MS = 300;
// Expo-out: most of the distance is covered at once, the rest settles slowly.
const FAST_START_SLOW_FINISH = "cubic-bezier(0.16, 1, 0.3, 1)";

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
      { duration: SLIDE_MS, easing: FAST_START_SLOW_FINISH }
    );
  }, [position]);
}

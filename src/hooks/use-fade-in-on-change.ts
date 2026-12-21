import { type RefObject, useLayoutEffect, useRef } from "react";

const FADE_MS = 300;
// Expo-out: most of the fade happens at once, the rest settles slowly.
const FAST_START_SLOW_FINISH = "cubic-bezier(0.16, 1, 0.3, 1)";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// When `key` changes, the element fades in where it now is, instead of popping in.
export function useFadeInOnChange(ref: RefObject<HTMLElement | null>, key: string) {
  const isFirstRender = useRef(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per key change by design
  useLayoutEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (!ref.current || prefersReducedMotion()) return;

    ref.current.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: FADE_MS,
      easing: FAST_START_SLOW_FINISH,
    });
  }, [key]);
}

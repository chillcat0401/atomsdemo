"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export { gsap, useGSAP };

export function useStudioEntrance<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useGSAP(() => {
    const motion = gsap.matchMedia();
    motion.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(ref.current, { y: 8, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.28, ease: "power3.out", clearProps: "transform,opacity",
      });
    });
    return () => motion.revert();
  }, { scope: ref });
  return ref;
}

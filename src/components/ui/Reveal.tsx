"use client";

import {
  createElement,
  useEffect,
  useRef,
  useState,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Scroll-triggered reveal.
 *
 * Wraps content and fades/translates it into place the first time it scrolls
 * into view. The hidden state lives in the `reveal` utility class in globals.css
 * so a `prefers-reduced-motion` visitor (or a no-JS crawler, via the fallback in
 * the root layout) simply sees the content.
 *
 * `as` lets the reveal take over an existing semantic element (a `<section>`,
 * `<article>` or `<header>`) so pages can animate in place without adding a
 * wrapping element to the DOM.
 */

export type RevealVariant = "up" | "left" | "right" | "scale" | "blur";

export type RevealTag =
  | "div"
  | "section"
  | "article"
  | "header"
  | "footer"
  | "aside"
  | "nav"
  | "ul"
  | "ol"
  | "li";

export interface RevealProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  /** The element the reveal renders as. Defaults to a `div`. */
  as?: RevealTag;
  variant?: RevealVariant;
  /** Milliseconds to wait before the transition starts — use for staggering. */
  delay?: number;
  /** Re-hide the element each time it leaves the viewport. */
  repeat?: boolean;
  /** Fraction of the element that must be visible before it reveals. */
  amount?: number;
}

export function Reveal({
  children,
  as = "div",
  variant = "up",
  delay = 0,
  repeat = false,
  amount = 0.2,
  className,
  style,
  ...rest
}: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  // Which side the element entered from, so it can roll in from the matching
  // edge — from below when scrolling down, from above when scrolling back up.
  const [dir, setDir] = useState<"down" | "up">("down");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const rootTop = entry.rootBounds?.top ?? 0;
            setDir(entry.boundingClientRect.top < rootTop ? "up" : "down");
            setShown(true);
            if (!repeat) observer.disconnect();
          } else if (repeat) {
            setShown(false);
          }
        }
      },
      { threshold: amount, rootMargin: "0px 0px -6% 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [amount, repeat]);

  const Tag = as as ElementType;

  return createElement(
    Tag,
    {
      ref,
      "data-reveal": "",
      "data-variant": variant,
      "data-dir": dir,
      className: cn("reveal", shown && "is-visible", className),
      style: { transitionDelay: `${delay}ms`, ...style },
      ...rest,
    },
    children,
  );
}

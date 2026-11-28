"use client";

import type { ElementType } from "react";
import { useInView } from "./hooks";

interface WrittenProps {
  text: string;
  /** Hold the words back until this turns true (a page being revealed, a section in view). */
  start?: boolean;
  /** ms before the first word. */
  delay?: number;
  /** ms between words. */
  pace?: number;
  className?: string;
  as?: ElementType;
  style?: React.CSSProperties;
}

/**
 * Text that writes itself one word at a time, as if a pen were moving across the page:
 * each word is drawn in from the left in wet amber ink and dries to the text colour.
 * Only opacity, clip-path and colour animate (no blur), so it stays cheap on long passages.
 * Screen readers get the whole sentence at once; reduced motion shows it written.
 */
export function Written({ text, start = true, delay = 0, pace = 55, className, as: Tag = "span", style }: WrittenProps) {
  const words = text.split(" ");
  return (
    <Tag className={className} style={style}>
      {words.map((w, i) => (
        <span key={i}>
          <span
            className={start ? "word-write" : "word-wait"}
            style={start ? { animationDelay: `${delay + i * pace}ms` } : undefined}
          >
            {w}
          </span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </Tag>
  );
}

/** Written, started when it scrolls into view. */
export function WrittenInView(props: Omit<WrittenProps, "start">) {
  const [ref, seen] = useInView<HTMLSpanElement>(0.3);
  return (
    <span ref={ref} className="inline">
      <Written {...props} start={seen} />
    </span>
  );
}

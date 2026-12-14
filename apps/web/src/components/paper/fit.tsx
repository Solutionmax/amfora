"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const SMALLEST = 0.2;

/**
 * A drawing with fixed measures, scaled as one piece to the room there is: never wider than
 * its column, and when `reserve` is given never taller than the screen minus that many pixels.
 */
export function Fit({
  width,
  height,
  max = 1,
  reserve,
  className,
  children,
}: {
  width: number;
  height: number;
  max?: number;
  reserve?: number;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const element = box.current;
    if (!element) return;

    const update = () => {
      // Inside the preview under Customization the page is not as tall as the window.
      const pageHeight = parseFloat(getComputedStyle(element).getPropertyValue("--page-height")) || window.innerHeight;
      const room = reserve === undefined ? Infinity : (pageHeight - reserve) / height;
      setScale(Math.max(SMALLEST, Math.min(max, element.clientWidth / width, room)));
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [width, height, max, reserve]);

  return (
    <div ref={box} className={cn("pp-fit", className)} style={{ height: height * (scale || SMALLEST) }}>
      {scale > 0 && <div style={{ width, height, transform: `translateX(-50%) scale(${scale})` }}>{children}</div>}
    </div>
  );
}

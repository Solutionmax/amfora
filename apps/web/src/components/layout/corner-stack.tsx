"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { useCornerUpdates } from "@/components/update/update-corner";

/** The upload cards of the page, handed to the corner by GlobalDropZone, which wraps the page frame. */
const CornerUploadsContext = createContext<ReactNode>(null);

export function CornerUploads({ cards, children }: { cards: ReactNode; children: ReactNode }) {
  return <CornerUploadsContext.Provider value={cards}>{children}</CornerUploadsContext.Provider>;
}

/** Room between the stack and the edge of a phone screen, so the page can scroll out from under it. */
const PHONE_GAP_PX = 12;

/**
 * The bottom right corner of the signed-in frame: one stack for uploads and update notices, so
 * they never cover each other. Uploads come and go on top; the update notice sits nearest the
 * corner. 24 px from the edges and 384 px wide; on a phone 12 px from the edges, full width, and
 * the page gets as much room at the bottom as the stack is high.
 */
export function CornerStack() {
  const uploads = useContext(CornerUploadsContext);
  const { cards, dialog } = useCornerUpdates();
  const stackRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const isShown = !!uploads || !!cards;

  useEffect(() => {
    const stack = stackRef.current;
    if (!stack) {
      setHeight(0);
      return;
    }
    const observer = new ResizeObserver(() => setHeight(stack.offsetHeight));
    observer.observe(stack);
    return () => observer.disconnect();
  }, [isShown]);

  return (
    <>
      {isShown && (
        <>
          <div aria-hidden="true" className="shrink-0 sm:hidden" style={{ height: height + PHONE_GAP_PX }} />
          <div
            ref={stackRef}
            data-testid="corner-stack"
            className="fixed bottom-6 right-6 z-50 flex w-96 flex-col gap-2.5 max-sm:inset-x-3 max-sm:bottom-3 max-sm:w-auto"
          >
            {uploads}
            {cards}
          </div>
        </>
      )}
      {dialog}
    </>
  );
}

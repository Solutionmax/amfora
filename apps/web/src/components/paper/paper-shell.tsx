"use client";

import { useEffect, useState, type ReactNode } from "react";

import { BareCardContext } from "@/components/auth/public-card";
import { Brand, Tools } from "@/components/brand/brand-bar";
import { BrandCredit } from "@/components/brand/brand-credit";
import { BrandMark } from "@/components/brand/brand-mark";
import { usePublicPreview } from "@/components/brand/public-preview";
import type { PublicStory, ShellProps } from "@/components/brand/public-shell";
import { initials } from "@/components/brand/stage-shell";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { Fit } from "@/components/paper/fit";
import { useAppInfo } from "@/contexts/app-info-context";
import { cn } from "@/lib/utils";

// Past this length the headline is a message and gets the smaller type.
const LONG_HEADLINE = 90;
/** How long each of the three promises around the ring is lit. */
const PROMISE_MS = 2600;
const RING_GAP = 0.02;
/** Screen height the ring leaves to the bar above and the line below. */
const RING_RESERVE = 190;
const SHEET_RESERVE = 260;

/** The sand table every page of the paper theme lies on: brand and tools above, the credit below. */
export function PaperTable({
  children,
  footnote,
  className,
}: {
  children: ReactNode;
  footnote?: string;
  className?: string;
}) {
  const { infoLoaded } = useAppInfo();

  // Wait for the name and the colours, so the page never shows the default brand first.
  if (!infoLoaded) return <LoadingScreen />;

  return (
    <div className={cn("pp", className)}>
      <header className="pp-top">
        <Brand />
        <Tools />
      </header>
      {children}
      <footer className="pp-foot">
        <BrandCredit className="rounded-md" />
        {footnote && <span className="ml-auto">{footnote}</span>}
      </footer>
    </div>
  );
}

/** Who it comes from: a round mark with initials, the name, and what they did. */
export function From({ sender }: { sender: NonNullable<PublicStory["sender"]> }) {
  return (
    <div className="pp-from">
      <span className="pp-av">{initials(sender.name) || "A"}</span>
      <span className="min-w-0">
        <b>{sender.name}</b> {sender.action}
        {sender.line ? ` · ${sender.line}` : ""}
      </span>
    </div>
  );
}

/** A sheet lying face down: there is something, and it is not shown here. */
export function FaceDown({ tab, turn = 3 }: { tab?: ReactNode; turn?: number }) {
  return (
    <div className="pp-flipc" style={{ ["--r" as string]: `${turn}deg` }}>
      <div className="pp-fl">
        <div className="pp-sealed">
          {tab && <span className="pp-tab">{tab}</span>}
          <BrandMark />
        </div>
      </div>
    </div>
  );
}

/**
 * Sign in. The ring is access: three arcs for the three promises, lit in turn, each with its
 * words beside it. While signing in the arcs join into one closed ring.
 */
function RingMain({ story, card }: { story: PublicStory; card: ReactNode }) {
  const { appName } = useAppInfo();
  const name = usePublicPreview()?.name ?? appName;
  const trust = story.trust ?? [];
  const isClosed = !!story.sealed;
  const [lit, setLit] = useState(0);
  const [isHeld, setIsHeld] = useState(false);

  useEffect(() => {
    if (isClosed || isHeld || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setLit((current) => (current + 1) % trust.length), PROMISE_MS);
    return () => clearInterval(id);
  }, [isClosed, isHeld, trust.length]);

  // Clockwise from the top: the first arc is on the right, the second below, the third on the left.
  const places = [
    { left: 638, top: 142 },
    { left: 309, top: 602, width: 190, textAlign: "center" as const },
    { left: 0, top: 142, textAlign: "right" as const },
  ];

  return (
    <main className="pp-main pp-ringed">
      <Fit width={808} height={690} reserve={RING_RESERVE} className="w-full max-lg:max-w-[330px]">
        <div className={cn("pp-ringbox", isClosed && "closed")}>
          <svg className="pp-ring" viewBox="0 0 660 660" aria-hidden="true">
            {trust.map((item, index) => {
              const from = index / trust.length + RING_GAP;
              const to = (index + 1) / trust.length - RING_GAP;
              return (
                <circle
                  key={item.title}
                  className={cn("la", (isClosed || index === lit) && "on")}
                  cx="330"
                  cy="330"
                  r="240"
                  fill="none"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={`${(to - from) * 100} 100`}
                  strokeDashoffset={-from * 100}
                  transform="rotate(-90 330 330)"
                  style={{ ["--o" as string]: (-index / trust.length) * 100 }}
                />
              );
            })}
          </svg>
          <div className="pp-logo">
            <BrandMark />
            <b>{name}</b>
            {story.text && <span>{story.text}</span>}
          </div>
          {trust.map((item, index) => (
            <div
              key={item.title}
              className={cn("pp-tag", (isClosed || index === lit) && "on")}
              style={places[index]}
              onPointerEnter={() => {
                setLit(index);
                setIsHeld(true);
              }}
              onPointerLeave={() => setIsHeld(false)}
            >
              <b>{item.title}</b>
              {item.text}
            </div>
          ))}
        </div>
      </Fit>

      <BareCardContext.Provider value>
        <div className="pp-form">{card}</div>
      </BareCardContext.Provider>

      <div className="pp-trust">
        {trust.map((item) => (
          <div key={item.title}>
            <b>{item.title}</b>
            {item.text}
          </div>
        ))}
      </div>
    </main>
  );
}

/** Every other page: the words on the left, the working card as one sheet on the right. */
function PlainMain({ story, card }: { story: PublicStory; card?: ReactNode }) {
  return (
    <main className="pp-main">
      <section className="pp-txt">
        {story.sender && <From sender={story.sender} />}
        {story.eyebrow && <span className="pp-kick">{story.eyebrow}</span>}
        <h1 className={cn(story.headline.length > LONG_HEADLINE && "long")}>{story.headline}</h1>
        {story.text && <p>{story.text}</p>}
        {story.action && <div className="pp-act">{story.action}</div>}
        {story.facts && story.facts.length > 0 && (
          <dl className="pp-facts">
            {story.facts.map((fact) => (
              <span key={fact.label}>
                <dt className="font-semibold text-ink">{fact.label}</dt>
                <dd className="tabular-nums">{fact.value}</dd>
              </span>
            ))}
          </dl>
        )}
      </section>
      <section className="pp-side">
        {card ? (
          <div className="pp-card">{card}</div>
        ) : (
          // Nothing to hand over: the place where a sheet would lie is empty.
          <Fit width={430} height={560} max={0.85} reserve={SHEET_RESERVE} className="w-full max-lg:hidden">
            <div className="pp-flipc gone" style={{ ["--r" as string]: "3deg" }}>
              <div className="pp-spot" />
            </div>
          </Fit>
        )}
      </section>
    </main>
  );
}

/** Sign in, receive and every state without its own drawing, in the paper theme. */
export function PaperShell({ story, card, footnote, children }: ShellProps) {
  // Three promises and something to fill in: that is a sign-in page, and it gets the ring.
  const hasRing = story.trust?.length === 3 && !!card;

  return (
    <PaperTable footnote={footnote}>
      {hasRing ? <RingMain story={story} card={card} /> : <PlainMain story={story} card={card} />}
      {children}
    </PaperTable>
  );
}

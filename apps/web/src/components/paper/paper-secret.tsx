"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { IconCheck, IconCopy, IconEye, IconKey, IconLock, IconShieldCheck } from "@tabler/icons-react";
import axios from "axios";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { HOURS_PER_DAY, secretLink, secretOptions } from "@/app/secrets/lib/secret-options";
import { FormError } from "@/components/auth/public-card";
import { BrandMark } from "@/components/brand/brand-mark";
import { Segmented } from "@/components/calm/segmented";
import { Fit } from "@/components/paper/fit";
import { PaperTable } from "@/components/paper/paper-shell";
import { emptyDraft, isDraftReady, sealDraft, type SecretDraft } from "@/components/secrets/secret-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { useAppInfo } from "@/contexts/app-info-context";
import { createAnonymousSecret, type SecretLimits } from "@/http/endpoints/secrets";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

const HTTP_TOO_MANY = 429;
const MAX_PASSPHRASE_LENGTH = 200;
const COPIED_MS = 1600;
const SHEET = { width: 430, height: 540 };
/** Screen height the sheet leaves to the bar above and the link under it. */
const SHEET_RESERVE = 300;
const STRIPS = 14;
/** The strips have fallen when this much time has passed. */
const SHRED_MS = 1800;

/** The page of a secret: its words in two parts, with the sheet between them on a small screen. */
function SecretTable({ head, sheet, controls }: { head: ReactNode; sheet: ReactNode; controls: ReactNode }) {
  return (
    <>
      <section className="pp-txt pp-a-head">{head}</section>
      <section className="pp-side pp-a-side">{sheet}</section>
      <section className="pp-txt pp-a-ctl">{controls}</section>
    </>
  );
}

/** The back of a sheet: sealed, with the mark of the installation in the middle. */
function Sealed({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn("pp-sealed", className)}>
      <span className="pp-tab">
        <IconLock aria-hidden="true" />
        {label}
      </span>
      <BrandMark />
    </div>
  );
}

/**
 * Making a secret without an account. You write it on the sheet; sealing turns the sheet over
 * and hands you the link, once.
 */
export function PaperSecretCreate({ limits }: { limits: SecretLimits }) {
  const t = useTranslations("secrets");
  const p = useTranslations("paper.secret");
  const { appName } = useAppInfo();
  const options = useMemo(() => secretOptions(limits), [limits]);
  const [draft, setDraft] = useState<SecretDraft>(() => emptyDraft(options));
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const set = (patch: Partial<SecretDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const isSealed = link !== null;

  useEffect(() => {
    if (!isCopied) return;
    const timer = window.setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [isCopied]);

  const seal = async (event: FormEvent) => {
    event.preventDefault();
    if (!isDraftReady(draft) || isSealed) return;
    setIsBusy(true);
    setError(null);
    try {
      const { request, linkKey } = await sealDraft(draft);
      const { id } = await createAnonymousSecret(request);
      setLink(secretLink(window.location.origin, id, linkKey));
    } catch (cause) {
      const tooMany = axios.isAxiosError(cause) && cause.response?.status === HTTP_TOO_MANY;
      setError(tooMany ? t("public.tooManySecrets") : t("createFailed"));
    } finally {
      setIsBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await copyText(link);
      setIsCopied(true);
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const another = () => {
    setLink(null);
    setDraft(emptyDraft(options));
  };

  const expiryLabel = (hours: number) =>
    hours % HOURS_PER_DAY === 0 ? t("days", { count: hours / HOURS_PER_DAY }) : t("hours", { count: hours });
  const opens = draft.maxOpens === 1 ? p("once") : p("times", { count: draft.maxOpens });

  return (
    <PaperTable>
      <main className="contents">
        <form className="pp-main write" onSubmit={seal}>
          <SecretTable
            head={
              <>
                <div className="pp-from">
                  <IconKey aria-hidden="true" />
                  <span>
                    <b>{t("public.createTitle")}</b> · {t("public.noAccount")}
                  </span>
                </div>
                <h1>
                  {p("headline")}
                  <br />
                  {opens}
                </h1>
                <p>{p("text", { app: appName })}</p>
              </>
            }
            sheet={
              <>
                <Fit {...SHEET} reserve={SHEET_RESERVE} className="w-full">
                  <div className="pp-flipc" style={{ ["--r" as string]: "-2.5deg" }}>
                    <div className={cn("pp-fl", isSealed && "flip")}>
                      <div className="s1 pp-note" inert={isSealed}>
                        <small>{p("notSent")}</small>
                        <textarea
                          aria-label={t("form.secret")}
                          value={draft.text}
                          maxLength={limits.maxLength}
                          placeholder={t("form.secretPlaceholder")}
                          onChange={(event) => set({ text: event.target.value })}
                          autoComplete="off"
                          spellCheck={false}
                          disabled={isBusy}
                          autoFocus
                        />
                      </div>
                      <Sealed className="s2" label={`${p("sealed")} ${opens}`} />
                    </div>
                  </div>
                </Fit>
                {link && (
                  <div className="pp-linkbar">
                    <code data-testid="secret-link">{link}</code>
                    <Button type="button" onClick={() => void copy()}>
                      {isCopied ? <IconCheck /> : <IconCopy />}
                      <span aria-live="polite">{isCopied ? t("linkCopied") : t("copyLink")}</span>
                    </Button>
                    <em>{t("public.readyText")}</em>
                  </div>
                )}
              </>
            }
            controls={
              <>
                <FormError>{error}</FormError>
                <fieldset className="pp-opts" disabled={isBusy || isSealed}>
                  <div>
                    <span>{t("form.canBeOpened")}</span>
                    <Segmented
                      label={t("form.canBeOpened")}
                      value={draft.maxOpens}
                      onChange={(maxOpens) => set({ maxOpens })}
                      disabled={isBusy || isSealed}
                      options={options.openCounts.map((count) => ({
                        value: count,
                        label: count === 1 ? t("times", { count }) : String(count),
                      }))}
                    />
                  </div>
                  <div>
                    <span>{t("form.expires")}</span>
                    <Segmented
                      label={t("form.expires")}
                      value={draft.expiryHours}
                      onChange={(expiryHours) => set({ expiryHours })}
                      disabled={isBusy || isSealed}
                      options={options.expiryHours.map((hours) => ({ value: hours, label: expiryLabel(hours) }))}
                    />
                  </div>
                  <div>
                    <label htmlFor="secret-use-passphrase" className="min-w-0 flex-1">
                      {t("form.passphrase")}
                      <span className="block text-[12.5px] font-normal text-ink-3">{t("form.passphraseHint")}</span>
                    </label>
                    <Switch
                      id="secret-use-passphrase"
                      checked={draft.usePassphrase}
                      onCheckedChange={(usePassphrase) => set({ usePassphrase, passphrase: "" })}
                    />
                    {draft.usePassphrase && (
                      <Input
                        aria-label={t("form.passphrase")}
                        className="w-full"
                        value={draft.passphrase}
                        maxLength={MAX_PASSPHRASE_LENGTH}
                        onChange={(event) => set({ passphrase: event.target.value })}
                        autoComplete="off"
                      />
                    )}
                  </div>
                </fieldset>
                <div className="pp-act">
                  {isSealed ? (
                    <Button type="button" variant="outline" className="pp-btn" onClick={another}>
                      {t("public.another")}
                    </Button>
                  ) : (
                    <Button type="submit" className="pp-btn" disabled={isBusy || !isDraftReady(draft)}>
                      <IconLock className="size-[18px]" />
                      {isBusy ? t("form.sealing") : t("form.create")}
                    </Button>
                  )}
                  <span className="tabular-nums">
                    {isSealed
                      ? p("locked")
                      : `${draft.text.length.toLocaleString()} / ${limits.maxLength.toLocaleString()}`}
                  </span>
                </div>
              </>
            }
          />
        </form>
      </main>
    </PaperTable>
  );
}

export type PaperSecretView =
  | { step: "loading" }
  | { step: "gone" }
  | { step: "waiting"; hasPassphrase: boolean; opensLeft: number }
  | { step: "shown"; text: string; opensLeft: number };

/**
 * Opening a secret. The sheet lies face down until the button turns it over. When the reader
 * is done the sheet goes through the shredder: by then the server has long destroyed its copy,
 * the shredder only clears this screen.
 */
export function PaperSecretOpen({
  view,
  error,
  isBusy,
  passphrase,
  onPassphrase,
  onReveal,
}: {
  view: PaperSecretView;
  error: string | null;
  isBusy: boolean;
  passphrase: string;
  onPassphrase: (value: string) => void;
  onReveal: (event: FormEvent) => void;
}) {
  const t = useTranslations("secrets.public");
  const format = useTranslations("secrets");
  const p = useTranslations("paper.secret");
  const common = useTranslations("public.state");
  const { appName } = useAppInfo();
  const [isCopied, setIsCopied] = useState(false);
  // Shredding first shows the strips falling, then forgets the text.
  const [shred, setShred] = useState<"no" | "falling" | "done">("no");

  useEffect(() => {
    if (!isCopied) return;
    const timer = window.setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [isCopied]);

  useEffect(() => {
    if (shred !== "falling") return;
    const timer = window.setTimeout(() => setShred("done"), SHRED_MS);
    return () => window.clearTimeout(timer);
  }, [shred]);

  const shown = view.step === "shown" && shred !== "done" ? view : null;
  const opensLeft = view.step === "shown" || view.step === "waiting" ? view.opensLeft : 0;
  const isGone = view.step === "gone" || shred !== "no";

  const copy = async () => {
    if (!shown) return;
    try {
      await copyText(shown.text);
      setIsCopied(true);
    } catch {
      toast.error(format("copyFailed"));
    }
  };

  let title = t("waitingTitle");
  let text = "";
  if (view.step === "gone") {
    title = t("goneTitle");
    text = t("goneText");
  } else if (shred !== "no") {
    title = p("shredded");
    text = opensLeft > 0 ? t("worksMore", { count: opensLeft }) : p("shreddedText", { app: appName });
  } else if (view.step === "shown") {
    title = opensLeft > 0 ? t("shownTitle") : p("onlyTime");
    text = opensLeft > 0 ? t("shownTextMore") : t("shownTextLast");
  } else if (view.step === "waiting") {
    const more = opensLeft > 1 ? t("opensMore", { count: opensLeft }) : t("opensOnce");
    text = `${view.hasPassphrase ? `${t("hasPassphrase")} ` : ""}${more} ${t("thenDestroyed")}`;
  }

  const note = shown && (
    <>
      <small>{p("opened")}</small>
      <pre data-testid="secret-text" tabIndex={0}>
        {shown.text}
      </pre>
    </>
  );

  return (
    <PaperTable>
      <main className="contents">
        <form className="pp-main write" onSubmit={onReveal}>
          <SecretTable
            head={
              <>
                <div className="pp-from">
                  <IconKey aria-hidden="true" />
                  <span>
                    <b>{p("aSecret")}</b> · {p("through", { app: appName })}
                  </span>
                </div>
                <h1 aria-live="polite">{title}</h1>
                {text && <p>{text}</p>}
              </>
            }
            sheet={
              <Fit {...SHEET} reserve={SHEET_RESERVE} className="w-full">
                <div className={cn("pp-flipc", isGone && "gone")} style={{ ["--r" as string]: "3deg" }}>
                  <div className="pp-spot">{p("empty")}</div>
                  <div className={cn("pp-fl", shown && "flip")}>
                    <Sealed className="s1" label={p("sealed")} />
                    <div className="s2 pp-note">
                      {note}
                      {shown && (
                        <span className="pp-pill">
                          <button type="button" onClick={() => void copy()}>
                            {isCopied ? <IconCheck aria-hidden="true" /> : <IconCopy aria-hidden="true" />}
                            <span aria-live="polite">{isCopied ? t("copied") : t("copy")}</span>
                          </button>
                        </span>
                      )}
                    </div>
                  </div>
                  {shred === "falling" && (
                    <div className="pp-shreds" aria-hidden="true">
                      {Array.from({ length: STRIPS }, (_, index) => (
                        <div
                          key={index}
                          className="pp-strip"
                          style={{
                            left: (index * SHEET.width) / STRIPS,
                            width: SHEET.width / STRIPS + 0.6,
                            ["--i" as string]: index,
                            ["--t" as string]: `${(index % 2 ? 1 : -1) * (4 + (index % 3) * 4)}deg`,
                          }}
                        >
                          <div
                            className="pp-note"
                            style={{ left: (-index * SHEET.width) / STRIPS, width: SHEET.width }}
                          >
                            {note}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Fit>
            }
            controls={
              <>
                {view.step === "waiting" && (
                  <>
                    <FormError>{error}</FormError>
                    {view.hasPassphrase && (
                      <label className="mb-5 grid max-w-[400px] gap-1.5 text-[13px] font-semibold">
                        {format("form.passphrase")}
                        <PasswordInput
                          id="secret-passphrase"
                          value={passphrase}
                          onChange={(event) => onPassphrase(event.target.value)}
                          autoComplete="off"
                          autoFocus
                          required
                        />
                        <span className="font-normal text-ink-3">{t("passphraseHint")}</span>
                      </label>
                    )}
                    <div className="pp-act">
                      <Button type="submit" className="pp-btn" disabled={isBusy || (view.hasPassphrase && !passphrase)}>
                        <IconEye className="size-[18px]" />
                        {isBusy ? t("opening") : t("show")}
                      </Button>
                    </div>
                    <div className="pp-facts">
                      {!view.hasPassphrase && (
                        <span>
                          <IconShieldCheck aria-hidden="true" />
                          {t("previewSafe")}
                        </span>
                      )}
                      <span>
                        <IconLock aria-hidden="true" />
                        {p("unlocked")}
                      </span>
                    </div>
                  </>
                )}
                {shown && shred === "no" && (
                  <>
                    <div className="pp-act">
                      <Button type="button" variant="outline" className="pp-btn" onClick={() => setShred("falling")}>
                        {p("shred")}
                      </Button>
                    </div>
                    <div className="pp-facts">
                      <span>
                        <IconCheck aria-hidden="true" />
                        {opensLeft > 0 ? t("worksMore", { count: opensLeft }) : t("destroyed")}
                      </span>
                    </div>
                  </>
                )}
                {isGone && (
                  <div className="pp-act">
                    <Button asChild variant="outline" className="pp-btn">
                      <Link href="/">{common("backHome")}</Link>
                    </Button>
                  </div>
                )}
              </>
            }
          />
        </form>
      </main>
    </PaperTable>
  );
}

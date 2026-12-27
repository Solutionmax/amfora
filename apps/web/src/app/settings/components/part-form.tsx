"use client";

import { useMemo, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { BlockSave } from "@/components/ui/block-save";
import { FormSection } from "@/components/ui/form-section";
import { LeaveGuard } from "@/components/ui/leave-dialog";
import { LineList } from "@/components/ui/line-list";
import { blockKeyAction, blockState, type BlockSaveState } from "@/lib/block-save";
import {
  ANONYMOUS_SECRET_FIELDS,
  blocksForPart,
  blockText,
  partById,
  SMTP_FIELDS,
  type PartId,
  type SettingsRow,
} from "../constants";
import { useBlockForm, type Flash } from "../hooks/use-block-form";
import type { Config } from "../types";
import { AnonymousSecretsNote } from "./anonymous-secrets-note";
import { PartHead, PartLoadError, PartLoading } from "./part-head";
import { useSettingsArea } from "./settings-context";
import { SettingField, SettingsFormApi, SettingSwitchRow } from "./settings-input";
import { SmtpTestButton } from "./smtp-test-button";

const formId = (part: string) => `settings-part-${part}`;

/** Email fields follow the "send email" and "no sign in" switches, secret limits their own switch. */
function isVisible(key: string, form: SettingsFormApi): boolean {
  if (SMTP_FIELDS.includes(key) && form.watch("configs.smtpEnabled") !== "true") return false;
  if ((key === "smtpUser" || key === "smtpPass") && form.watch("configs.smtpNoAuth") === "true") return false;
  if (ANONYMOUS_SECRET_FIELDS.includes(key) && form.watch("configs.secretsAnonymousEnabled") !== "true") return false;
  return true;
}

/** How the fields of a block show: a dot while changed, a short sign after a save or a discard. */
interface RowsView {
  byKey: Map<string, Config>;
  form: SettingsFormApi;
  changed: ReadonlySet<string>;
  flash: Flash | null;
}

/** Consecutive switches share one hairline list; other rows stand alone or in pairs. */
function renderRows(rows: readonly SettingsRow[], { byKey, form, changed, flash }: RowsView): ReactNode[] {
  const out: ReactNode[] = [];
  let switches: Config[] = [];
  const marks = (key: string) => ({
    changed: changed.has(key),
    flash: flash?.keys.includes(key) ? flash.kind : undefined,
  });

  const flush = () => {
    if (switches.length === 0) return;
    const group = switches;
    out.push(
      <LineList key={`switches-${group[0].key}`} className="-my-3 min-w-0">
        {group.map((config) => (
          <SettingSwitchRow key={config.key} config={config} form={form} {...marks(config.key)} />
        ))}
      </LineList>
    );
    switches = [];
  };

  rows.forEach((row) => {
    const configs = (typeof row === "string" ? [row] : [...row])
      .filter((key) => isVisible(key, form))
      .map((key) => byKey.get(key))
      .filter((config): config is Config => !!config);

    if (configs.length === 0) return;
    if (configs.length === 1 && configs[0].type === "boolean") {
      switches.push(configs[0]);
      return;
    }

    flush();
    out.push(
      configs.length === 2 ? (
        <div key={configs[0].key} className="grid gap-[18px] sm:grid-cols-2 sm:gap-3.5">
          {configs.map((config) => (
            <SettingField key={config.key} config={config} form={form} {...marks(config.key)} />
          ))}
        </div>
      ) : (
        <SettingField key={configs[0].key} config={configs[0]} form={form} {...marks(configs[0].key)} />
      )
    );
  });
  flush();

  return out;
}

/**
 * One part of the settings area: its blocks, label on the left and fields on the right. Every block
 * saves on its own: a change opens a line under that block with Discard and Save, and Save itself
 * confirms. Enter in a field saves its block, Escape puts the block back. `before` and `after` are
 * drawn around the blocks, such as the version on General.
 */
export function PartForm({ partId, before, after }: { partId: PartId; before?: ReactNode; after?: ReactNode }) {
  const t = useTranslations();
  const area = useSettingsArea();
  const part = partById(partId)!;

  const groupConfigs = useMemo(
    () => area.configs.filter((config) => (config.group || "general") === part.group),
    [area.configs, part.group]
  );
  const blocks = useMemo(
    () =>
      blocksForPart(
        part,
        groupConfigs.map((config) => config.key)
      ),
    [part, groupConfigs]
  );
  const byKey = useMemo(() => new Map(groupConfigs.map((config) => [config.key, config])), [groupConfigs]);
  const blockForm = useBlockForm(blocks, byKey);
  const { form } = blockForm;

  if (area.error && area.configs.length === 0) return <PartLoadError part={partId} />;
  if (area.isLoading) return <PartLoading part={partId} />;

  const valueOf = (key: string, fallback: string) => String(form.getValues(`configs.${key}`) || fallback);
  const smtpOn = form.watch("configs.smtpEnabled") === "true";
  const changed = new Set([...blockForm.changes.values()].flat());

  const onKeyDown = (blockId: string, state: BlockSaveState) => (event: KeyboardEvent<HTMLElement>) => {
    // Keys from a list or a dialog drawn elsewhere on the page are not this block's.
    if (!(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) return;
    const action = blockKeyAction(
      { key: event.key, defaultPrevented: event.defaultPrevented, isComposing: event.nativeEvent.isComposing },
      { tagName: event.target.tagName, type: (event.target as HTMLInputElement).type }
    );
    if (action === "save") {
      event.preventDefault();
      void blockForm.save(blockId);
    } else if (action === "discard" && state !== "idle" && state !== "saving") {
      event.preventDefault();
      blockForm.discard(blockId);
    }
  };

  return (
    <>
      <PartHead part={partId} />
      <form id={formId(partId)} onSubmit={(event) => event.preventDefault()} noValidate>
        <div className="border-t border-line [&>section:first-child]:pt-7 md:[&>section:first-child]:pt-8 md:[&>section]:grid-cols-[188px_minmax(0,1fr)] md:[&>section]:gap-9">
          {before}
          {blocks.map((block) => {
            const changes = blockForm.changes.get(block.id)?.length ?? 0;
            const outcome = blockForm.outcomes[block.id];
            const state = blockState(outcome, changes);
            return (
              <FormSection
                key={block.id}
                title={blockText(t, block.id, "title")}
                description={blockText(t, block.id, "description")}
                onKeyDown={onKeyDown(block.id, state)}
                footer={
                  <BlockSave
                    state={state}
                    changes={changes}
                    reason={outcome?.kind === "error" ? outcome.reason : undefined}
                    onSave={() => void blockForm.save(block.id)}
                    onDiscard={() => blockForm.discard(block.id)}
                  />
                }
              >
                {renderRows(block.rows, { byKey, form: form as SettingsFormApi, changed, flash: blockForm.flash })}
                {/* The saved value: until it is saved the page still sends visitors to sign in. */}
                {block.id === "anonymousSecrets" && area.values.secretsAnonymousEnabled === "true" && (
                  <AnonymousSecretsNote />
                )}
                {block.id === "activity" && (
                  <p className="text-[12.5px] text-ink-3">{t("settings.calm.blocks.activity.note")}</p>
                )}
                {block.id === "outgoing" && smtpOn && (
                  <SmtpTestButton
                    getFormValues={() => ({
                      smtpEnabled: valueOf("smtpEnabled", "false"),
                      smtpHost: valueOf("smtpHost", ""),
                      smtpPort: valueOf("smtpPort", ""),
                      smtpUser: valueOf("smtpUser", ""),
                      smtpPass: valueOf("smtpPass", ""),
                      smtpSecure: valueOf("smtpSecure", "auto"),
                      smtpNoAuth: valueOf("smtpNoAuth", "false"),
                      smtpTrustSelfSigned: valueOf("smtpTrustSelfSigned", "false"),
                      smtpFromName: valueOf("smtpFromName", ""),
                      smtpFromEmail: valueOf("smtpFromEmail", ""),
                    })}
                  />
                )}
              </FormSection>
            );
          })}
        </div>
        {after}
      </form>
      <LeaveGuard
        where={t(`admin.settings.parts.${partId}.title`)}
        changes={blockForm.leaveChanges}
        onSave={blockForm.saveAll}
        onDiscard={blockForm.discardAll}
      />
    </>
  );
}

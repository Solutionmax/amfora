import { useEffect, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";

import { BlockSave } from "@/components/ui/block-save";
import { Field, FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { LeaveGuard, type LeaveChange } from "@/components/ui/leave-dialog";
import { useBlockOutcomes } from "@/hooks/use-block-outcomes";
import { blockKeyAction, blockState, changeSides, isNoAnswer } from "@/lib/block-save";
import { ProfileFormProps } from "../types";
import { CredentialVerification } from "./credential-verification";

const FORM_ID = "profile-account";
/** The account fields that count as a change; the current password only proves who you are. */
const ACCOUNT_FIELDS = ["firstName", "lastName", "username", "email"] as const;
type AccountField = (typeof ACCOUNT_FIELDS)[number];
const isAccountField = (name: string | undefined): name is AccountField =>
  (ACCOUNT_FIELDS as readonly string[]).includes(name ?? "");

/** Account: names, username and email. A change opens the line under the block with Discard and Save. */
export function ProfileForm({ form, onSubmit, providers }: ProfileFormProps) {
  const t = useTranslations();
  const { outcomes, set: setOutcome, touch, run } = useBlockOutcomes();
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, dirtyFields, defaultValues },
  } = form;

  // Typing again after a failed or held back save makes the line count the changes again.
  useEffect(() => {
    const subscription = watch((_values, { name }) => {
      if (isAccountField(name)) touch(FORM_ID);
    });
    return () => subscription.unsubscribe();
  }, [watch, touch]);

  const outcome = outcomes[FORM_ID];
  const changed = ACCOUNT_FIELDS.filter((field) => dirtyFields[field]);
  const state = blockState(outcome, changed.length);

  const label: Record<AccountField, string> = {
    firstName: t("profile.form.firstName"),
    lastName: t("profile.form.lastName"),
    username: t("profile.form.username"),
    email: t("profile.form.email"),
  };
  const values = watch();
  const leaveChanges: LeaveChange[] = changed.map((field) => ({
    key: field,
    label: label[field],
    ...changeSides(defaultValues?.[field] ?? "", values[field] ?? ""),
  }));

  const save = () =>
    new Promise<boolean>((resolve) => {
      if (changed.length === 0) return resolve(true);
      if (outcome?.kind === "saving") return resolve(false);
      void handleSubmit(
        async (data) =>
          resolve(
            await run(
              FORM_ID,
              () => onSubmit(data),
              (error) => (isNoAnswer(error) ? t("ui.blockSave.noAnswer") : t("ui.blockSave.refused"))
            )
          ),
        () => {
          setOutcome(FORM_ID, { kind: "invalid" });
          resolve(false);
        }
      )();
    });

  const discard = () => {
    if (outcome?.kind === "saving") return;
    reset();
    setOutcome(FORM_ID, null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) return;
    const action = blockKeyAction(
      { key: event.key, defaultPrevented: event.defaultPrevented, isComposing: event.nativeEvent.isComposing },
      { tagName: event.target.tagName, type: (event.target as HTMLInputElement).type }
    );
    if (action === "save") {
      event.preventDefault();
      void save();
    } else if (action === "discard" && state !== "idle" && state !== "saving") {
      event.preventDefault();
      discard();
    }
  };

  return (
    <FormSection
      title={t("profile.calm.account")}
      description={t("profile.calm.accountHint")}
      onKeyDown={onKeyDown}
      footer={
        <BlockSave
          state={state}
          changes={changed.length}
          reason={outcome?.kind === "error" ? outcome.reason : undefined}
          onSave={() => void save()}
          onDiscard={discard}
        />
      }
    >
      <form id={FORM_ID} className="grid gap-[18px]" onSubmit={(event) => event.preventDefault()} noValidate>
        <div className="grid gap-[18px] sm:grid-cols-2 sm:gap-3.5">
          <Field
            label={t("profile.form.firstName")}
            htmlFor="profile-first-name"
            error={errors.firstName?.message}
            changed={!!dirtyFields.firstName}
          >
            <Input
              id="profile-first-name"
              autoComplete="given-name"
              aria-invalid={!!errors.firstName}
              {...register("firstName")}
            />
          </Field>
          <Field
            label={t("profile.form.lastName")}
            htmlFor="profile-last-name"
            error={errors.lastName?.message}
            changed={!!dirtyFields.lastName}
          >
            <Input
              id="profile-last-name"
              autoComplete="family-name"
              aria-invalid={!!errors.lastName}
              {...register("lastName")}
            />
          </Field>
        </div>
        <Field
          label={t("profile.form.username")}
          htmlFor="profile-username"
          hint={t("profile.calm.usernameHint")}
          error={errors.username?.message}
          changed={!!dirtyFields.username}
        >
          <Input
            id="profile-username"
            autoComplete="username"
            aria-invalid={!!errors.username}
            {...register("username")}
          />
        </Field>
        <Field
          label={t("profile.form.email")}
          htmlFor="profile-email"
          error={errors.email?.message}
          changed={!!dirtyFields.email}
        >
          <Input
            id="profile-email"
            type="email"
            autoComplete="email"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
        </Field>
        <CredentialVerification id="profile-current-password" register={register} providers={providers} />
      </form>
      <LeaveGuard where={t("profile.pageTitle")} changes={leaveChanges} onSave={save} onDiscard={discard} />
    </FormSection>
  );
}

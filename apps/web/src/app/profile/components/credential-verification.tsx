"use client";

import { useState } from "react";
import { startAuthentication } from "@simplewebauthn/browser";
import { useTranslations } from "next-intl";

import { TextButton } from "@/components/calm/section-heading";
import { Field } from "@/components/ui/form-section";
import { PasswordInput } from "@/components/ui/password-input";
import apiInstance from "@/config/api";
import { usePasskeysAvailable } from "@/hooks/use-passkeys-available";

/** A separate proof, never inferred from the age of the signed-in session. */
export function CredentialVerification({
  id,
  register,
  providers = [],
}: {
  id: string;
  register: any;
  providers?: { name: string; displayName: string }[];
}) {
  const t = useTranslations();
  const available = usePasskeysAvailable();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function verify() {
    setBusy(true);
    try {
      const options = (await apiInstance.post("/api/auth/passkeys/reauthenticate/options", {})).data;
      const response = await startAuthentication({ optionsJSON: options });
      await apiInstance.post("/api/auth/passkeys/reauthenticate/verify", { response });
      setMessage(t("profile.verification.ready"));
    } catch {
      setMessage(t("profile.verification.failed"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Field
      label={t("profile.verification.password")}
      htmlFor={id}
      hint={
        <>
          {t("profile.verification.hintShort")}
          {available && (
            <>
              {" "}
              <TextButton disabled={busy} onClick={verify} className="text-[12.5px]">
                {t("profile.verification.passkeyInstead")}
              </TextButton>
            </>
          )}
          {providers.map((provider) => (
            <a
              key={provider.name}
              href={`/api/auth/providers/${encodeURIComponent(provider.name)}/authorize?reauthenticate=true`}
              className="ml-2 font-semibold text-primary hover:underline"
            >
              {t("profile.verification.provider", { name: provider.displayName })}
            </a>
          ))}
          {message && (
            <span role="status" className="mt-1 block text-ink-2">
              {message}
            </span>
          )}
        </>
      }
    >
      <PasswordInput id={id} autoComplete="current-password" {...register("currentPassword")} />
    </Field>
  );
}

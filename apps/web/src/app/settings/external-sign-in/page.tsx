"use client";

import { AuthProvidersSettings } from "../components/auth-provider-form/auth-providers-settings";
import { PartHead } from "../components/part-head";

export default function ExternalSignInSettingsPage() {
  return (
    <>
      <PartHead part="external-sign-in" />
      <div className="border-t border-line pt-7 md:[&>section]:grid-cols-[188px_minmax(0,1fr)] md:[&>section]:gap-9">
        <AuthProvidersSettings />
      </div>
    </>
  );
}

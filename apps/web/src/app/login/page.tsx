"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { PublicCard } from "@/components/auth/public-card";
import { usePublicPreview } from "@/components/brand/public-preview";
import { PublicShell, type PublicStory } from "@/components/brand/public-shell";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { ShareSecretLink } from "@/components/secrets/share-secret-link";
import { useAppInfo } from "@/contexts/app-info-context";
import { LoginForm } from "./components/login-form";
import { PasskeySignIn } from "./components/passkey-sign-in";
import { RegisterForm } from "./components/register-form";
import { SignInCard, signInStory } from "./components/sign-in-view";
import { TwoFactorVerification } from "./components/two-factor-verification";
import { useLogin } from "./hooks/use-login";

export default function LoginPage() {
  const t = useTranslations();
  const login = useLogin();
  const { firstAccess, appDescription, appName, appPublicTheme, loadAppInfo } = useAppInfo();
  const isPaper = (usePublicPreview()?.theme ?? appPublicTheme) === "paper";

  // The first-user state can change between visits. The answer the app asked for a moment ago
  // on its way here counts; creating the first user asks again itself.
  useEffect(() => {
    void loadAppInfo();
  }, [loadAppInfo]);

  // Signed in: the paper theme stays on its page and closes the ring while the app opens.
  if (login.isAuthenticated === null || (login.isAuthenticated === true && !isPaper)) {
    return <LoadingScreen />;
  }

  const story: PublicStory = {
    ...signInStory(t, { firstAccess: !!firstAccess, text: appDescription || undefined }),
    sealed: login.isSubmitting || login.isAuthenticated === true,
  };

  const card = firstAccess ? (
    <PublicCard title={t("register.buttons.createAdmin")} description={t("public.login.firstSub")}>
      <RegisterForm isVisible={login.isVisible} onToggleVisibility={login.toggleVisibility} />
    </PublicCard>
  ) : login.requiresTwoFactor ? (
    <TwoFactorVerification
      twoFactorCode={login.twoFactorCode}
      setTwoFactorCode={login.setTwoFactorCode}
      onSubmit={login.onTwoFactorSubmit}
      error={login.error}
      isSubmitting={login.isSubmitting}
    />
  ) : (
    <SignInCard appName={appName} title={isPaper ? story.headline : undefined}>
      <LoginForm
        error={login.error}
        isVisible={login.isVisible}
        onSubmit={login.onSubmit}
        onToggleVisibility={login.toggleVisibility}
        passwordAuthEnabled={login.passwordAuthEnabled}
        authConfigLoading={login.authConfigLoading}
      />
      {!login.authConfigLoading && login.passkeysAvailable && (
        <PasskeySignIn onSignIn={login.onPasskeySignIn} isBusy={login.isSubmitting} />
      )}
      <ShareSecretLink />
    </SignInCard>
  );

  return <PublicShell story={story} card={card} />;
}

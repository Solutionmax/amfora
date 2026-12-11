"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { browserSupportsWebAuthn, startAuthentication } from "@simplewebauthn/browser";
import axios from "axios";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { z } from "zod";

import { useAuth } from "@/contexts/auth-context";
import { getAuthConfig, getCurrentUser, login } from "@/http/endpoints";
import { getPasskeyLoginOptions, verifyPasskeyLogin } from "@/http/endpoints/auth/passkeys";
import { completeTwoFactorLogin } from "@/http/endpoints/auth/two-factor";
import type { LoginResponse } from "@/http/endpoints/auth/two-factor/types";
import { loginErrorKey } from "@/lib/login-error";
import { landingFor, safeNext } from "@/lib/two-factor-setup";
import { LoginFormValues } from "../schemas/schema";

export const loginSchema = z.object({
  emailOrUsername: z.string(),
  password: z.string(),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export function useLogin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations();
  // Where to go after signing in, when a page sent the visitor here: only ever a path on this site.
  const next = safeNext(searchParams.get("next"));
  const { isAuthenticated, setUser, setIsAdmin, setIsAuthenticated } = useAuth();
  const [isVisible, setIsVisible] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [twoFactorUserId, setTwoFactorUserId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [passwordAuthEnabled, setPasswordAuthEnabled] = useState(true);
  const [authConfigLoading, setAuthConfigLoading] = useState(true);
  const [passkeysAvailable, setPasskeysAvailable] = useState(false);

  useEffect(() => {
    if (isAuthenticated === true) {
      router.replace(next);
    }
  }, [isAuthenticated, router, next]);

  useEffect(() => {
    const errorParam = searchParams.get("error");
    const messageParam = searchParams.get("message");

    if (errorParam) {
      let message: string;

      if (messageParam) {
        message = decodeURIComponent(messageParam);
      } else {
        const errorKey = `auth.errors.${errorParam}`;
        message = t(errorKey);
      }

      setTimeout(() => {
        toast.error(message);
      }, 100);

      setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete("error");
        url.searchParams.delete("message");
        url.searchParams.delete("provider");
        window.history.replaceState({}, "", url.toString());
      }, 1000);
    }
  }, [searchParams, t]);

  useEffect(() => {
    const fetchAuthConfig = async () => {
      try {
        const response = await getAuthConfig();
        setPasswordAuthEnabled((response as any).data.passwordAuthEnabled);
        // The server says whether the address allows passkeys; the browser says whether it can.
        setPasskeysAvailable((response as any).data.passkeysAvailable === true && browserSupportsWebAuthn());
      } catch (error) {
        console.error("Failed to fetch auth config:", error);
        setPasswordAuthEnabled(true);
      } finally {
        setAuthConfigLoading(false);
      }
    };

    fetchAuthConfig();
  }, []);

  const toggleVisibility = () => setIsVisible(!isVisible);

  const onSubmit = async (data: LoginFormValues) => {
    setError(undefined);
    setIsSubmitting(true);

    try {
      if (!passwordAuthEnabled) {
        setError(t("errors.passwordAuthDisabled"));
        return;
      }

      const response = await login(data as any);
      const loginData = response.data as LoginResponse;

      if (loginData.requiresTwoFactor && loginData.userId && loginData.challengeId) {
        setChallengeId(loginData.challengeId);
        setRequiresTwoFactor(true);
        setTwoFactorUserId(loginData.userId);
        return;
      }

      if (loginData.user) {
        try {
          const userResponse = await getCurrentUser();
          if (userResponse?.data?.user) {
            const { isAdmin, ...userData } = userResponse.data.user;
            setUser(userData);
            setIsAdmin(isAdmin);
            setIsAuthenticated(true);
            router.replace(landingFor(userResponse.data.user, next));
            return;
          }
        } catch (userErr) {
          console.warn("Failed to fetch complete user data, using login data:", userErr);
        }

        const { isAdmin, ...userData } = loginData.user;
        setUser({ ...userData, image: null });
        setIsAdmin(isAdmin);
        setIsAuthenticated(true);
        router.replace(next);
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.error) {
        const serverError = String(err.response.data.error);
        const key = loginErrorKey(serverError);
        setError(t.has(key) ? t(key) : serverError);
      } else {
        setError(t("errors.unexpectedError"));
      }
      setIsAuthenticated(false);
      setUser(null);
      setIsAdmin(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  /** A passkey is a whole sign in: no password and no code. A cancelled prompt says nothing. */
  const onPasskeySignIn = async () => {
    setError(undefined);
    setIsSubmitting(true);

    try {
      const options = await getPasskeyLoginOptions();
      const answer = await startAuthentication({ optionsJSON: options });
      await verifyPasskeyLogin(answer);
      const { data } = await getCurrentUser();
      if (!data?.user) throw new Error("No user after passkey sign in");
      const { isAdmin, ...userData } = data.user;
      setUser(userData);
      setIsAdmin(isAdmin);
      setIsAuthenticated(true);
      router.replace(landingFor(data.user, next));
    } catch (err) {
      if ((err as { name?: string })?.name !== "NotAllowedError") setError(t("passkeys.errors.signInFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const onTwoFactorSubmit = async (rememberDevice: boolean = false) => {
    if (!twoFactorUserId || !twoFactorCode || !challengeId) {
      setError(t("twoFactor.messages.enterVerificationCode"));
      return;
    }

    setError(undefined);
    setIsSubmitting(true);

    try {
      const response = await completeTwoFactorLogin({
        challengeId,
        userId: twoFactorUserId,
        token: twoFactorCode,
        rememberDevice: rememberDevice,
      });

      try {
        const userResponse = await getCurrentUser();
        if (userResponse?.data?.user) {
          const { isAdmin, ...userData } = userResponse.data.user;
          setUser(userData);
          setIsAdmin(isAdmin);
          setIsAuthenticated(true);
          router.replace(landingFor(userResponse.data.user, next));
          return;
        }
      } catch (userErr) {
        console.warn("Failed to fetch complete user data after 2FA, using response data:", userErr);
      }

      const { isAdmin, ...userData } = response.data.user;
      setUser({ ...userData, image: userData.image ?? null });
      setIsAdmin(isAdmin);
      setIsAuthenticated(true);
      router.replace(next);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.error) {
        setError(err.response.data.error);
      } else {
        setError(t("twoFactor.errors.invalidTwoFactorCode"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    isAuthenticated,
    error,
    isVisible,
    toggleVisibility,
    onSubmit,
    requiresTwoFactor,
    twoFactorCode,
    setTwoFactorCode,
    onTwoFactorSubmit,
    isSubmitting,
    passwordAuthEnabled,
    authConfigLoading,
    passkeysAvailable,
    onPasskeySignIn,
  };
}

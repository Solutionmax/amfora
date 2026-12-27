"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useAppInfo } from "@/contexts/app-info-context";
import { useAuth } from "@/contexts/auth-context";
import {
  disableTwoFactor,
  generate2FASetup,
  generateBackupCodes,
  getTwoFactorStatus,
  verifyTwoFactorSetup,
} from "@/http/endpoints/auth/two-factor";
import type { TwoFactorSetupResponse, TwoFactorStatus } from "@/http/endpoints/auth/two-factor/types";
import { copyText } from "@/lib/clipboard";
import { loginErrorText } from "@/lib/login-error";

export function useTwoFactor() {
  const t = useTranslations();
  const { appName } = useAppInfo();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  /** True once the status has loaded; stays false after a failed load so the page can offer a retry. */
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [status, setStatus] = useState<TwoFactorStatus>({
    enabled: false,
    verified: false,
    availableBackupCodes: 0,
  });
  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
  const [isDisableModalOpen, setIsDisableModalOpen] = useState(false);
  const [isBackupCodesModalOpen, setIsBackupCodesModalOpen] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [verificationCode, setVerificationCode] = useState("");
  /** Typed again for each change: setting up, new codes, switching off. */
  const [password, setPassword] = useState("");
  const [isNewCodesModalOpen, setIsNewCodesModalOpen] = useState(false);
  const needsPassword = user?.hasPassword !== false;

  const loadStatus = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await getTwoFactorStatus();
      setStatus(response.data);
      setStatusLoaded(true);
      setStatusError(false);
    } catch (error) {
      setStatusError(true);
      console.error("Failed to load 2FA status:", error);
      toast.error(t("twoFactor.messages.statusLoadFailed"));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  const startSetup = async () => {
    try {
      setIsLoading(true);
      const response = await generate2FASetup({ appName });
      setSetupData(response.data);
      setIsSetupModalOpen(true);
    } catch (error) {
      console.error("Failed to generate 2FA setup:", error);
      toast.error(loginErrorText(t, error, t("twoFactor.messages.setupFailed")));
    } finally {
      setIsLoading(false);
    }
  };

  const verifySetup = async () => {
    if (!setupData || !verificationCode) {
      toast.error(t("twoFactor.messages.enterVerificationCode"));
      return;
    }

    try {
      setIsLoading(true);
      const response = await verifyTwoFactorSetup({
        token: verificationCode,
        secret: setupData.secret,
        ...(needsPassword ? { password } : {}),
      });

      if (response.data.success) {
        setBackupCodes(response.data.backupCodes);
        setIsSetupModalOpen(false);
        setIsBackupCodesModalOpen(true);
        setVerificationCode("");
        setPassword("");
        toast.success(t("twoFactor.messages.enabledSuccess"));
        await loadStatus();
      }
    } catch (error) {
      console.error("Failed to verify 2FA setup:", error);
      toast.error(loginErrorText(t, error, t("twoFactor.messages.verificationFailed")));
    } finally {
      setIsLoading(false);
    }
  };

  const disable2FA = async () => {
    if (!password) {
      toast.error(t("twoFactor.messages.enterPassword"));
      return;
    }

    try {
      setIsLoading(true);
      const response = await disableTwoFactor({ password });

      if (response.data.success) {
        setIsDisableModalOpen(false);
        setPassword("");
        toast.success(t("twoFactor.messages.disabledSuccess"));
        await loadStatus();
      }
    } catch (error) {
      console.error("Failed to disable 2FA:", error);
      toast.error(loginErrorText(t, error, t("twoFactor.messages.disableFailed")));
    } finally {
      setIsLoading(false);
    }
  };

  const generateNewBackupCodes = async () => {
    try {
      setIsLoading(true);
      const response = await generateBackupCodes(needsPassword ? { password } : {});
      setIsNewCodesModalOpen(false);
      setPassword("");
      setBackupCodes(response.data.backupCodes);
      setIsBackupCodesModalOpen(true);
      toast.success(t("twoFactor.messages.backupCodesGenerated"));
      await loadStatus();
    } catch (error) {
      console.error("Failed to generate backup codes:", error);
      toast.error(loginErrorText(t, error, t("twoFactor.messages.backupCodesFailed")));
    } finally {
      setIsLoading(false);
    }
  };

  const downloadBackupCodes = () => {
    const content = backupCodes.join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "amfora-backup-codes.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyBackupCodes = async () => {
    try {
      await copyText(backupCodes.join("\n"));
      toast.success(t("twoFactor.messages.backupCodesCopied"));
    } catch {
      toast.error(t("twoFactor.messages.backupCodesCopyFailed"));
    }
  };

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  return {
    isLoading,
    statusLoaded,
    statusError,
    status,
    setupData,
    backupCodes,
    verificationCode,
    password,
    needsPassword,

    isSetupModalOpen,
    isDisableModalOpen,
    isBackupCodesModalOpen,
    isNewCodesModalOpen,

    setVerificationCode,
    setPassword,
    setIsSetupModalOpen,
    setIsDisableModalOpen,
    setIsBackupCodesModalOpen,
    setIsNewCodesModalOpen,

    startSetup,
    verifySetup,
    disable2FA,
    generateNewBackupCodes,
    downloadBackupCodes,
    copyBackupCodes,
    loadStatus,
  };
}

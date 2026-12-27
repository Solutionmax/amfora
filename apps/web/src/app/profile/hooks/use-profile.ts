"use client";

import { useCallback, useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { useAuth } from "@/contexts/auth-context";
import { usePasswordMinLength } from "@/hooks/use-password-min-length";
import { getCurrentUser, removeAvatar, updateUser, uploadAvatar } from "@/http/endpoints";
import { rebaseValues } from "@/lib/block-save";

const ACCOUNT_FIELDS = ["firstName", "lastName", "username", "email"] as const;
/** The account fields of a user or of the form, as text. */
const accountOf = (source: Partial<Record<(typeof ACCOUNT_FIELDS)[number], unknown>> | null | undefined) =>
  Object.fromEntries(ACCOUNT_FIELDS.map((field) => [field, String(source?.[field] ?? "")])) as Record<
    (typeof ACCOUNT_FIELDS)[number],
    string
  >;

const createSchemas = (t: ReturnType<typeof useTranslations>, minLength: number) => ({
  profileSchema: z.object({
    firstName: z.string().min(1, t("validation.firstNameRequired")),
    lastName: z.string().min(1, t("validation.lastNameRequired")),
    username: z
      .string()
      .min(3, t("validation.usernameLength"))
      .regex(/^[^\s]+$/, t("validation.usernameSpaces")),
    email: z.string().email(t("validation.invalidEmail")),
    currentPassword: z.string().optional(),
  }),

  passwordSchema: z
    .object({
      currentPassword: z.string().optional(),
      newPassword: z.string().min(minLength, t("validation.passwordLength", { min: minLength })),
      confirmPassword: z.string().min(minLength, t("validation.passwordLength", { min: minLength })),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      error: t("validation.passwordsMatch"),
      path: ["confirmPassword"],
    }),
});

export type PasswordFormData = z.infer<ReturnType<typeof createSchemas>["passwordSchema"]>;
export type ProfileFormData = z.infer<ReturnType<typeof createSchemas>["profileSchema"]>;

export function useProfile() {
  const t = useTranslations();
  const { profileSchema, passwordSchema } = createSchemas(t, usePasswordMinLength());

  const { user: signedIn, setUser } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [isNewPasswordVisible, setIsNewPasswordVisible] = useState(false);
  const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
  });

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  const loadUserData = useCallback(async () => {
    try {
      const response = await getCurrentUser();

      setLoadError(false);
      setUserData(response.data.user);
      setUser(response.data.user);
      profileForm.reset({
        currentPassword: "",
        firstName: response.data.user.firstName,
        lastName: response.data.user.lastName,
        username: response.data.user.username,
        email: response.data.user.email,
      });
    } catch {
      setLoadError(true);
      toast.error(t("profile.errors.loadFailed"));
    } finally {
      setIsLoading(false);
    }
  }, [t, profileForm, setUser]);

  /** Saves the account block; a failure is thrown for the line under the block to show. */
  const onProfileSubmit = async (data: z.infer<typeof profileSchema>) => {
    const hasChanges = Object.keys(data)
      .filter((key) => key !== "currentPassword")
      .some((key) => data[key as keyof typeof data] !== userData[key]);

    if (!hasChanges) return;

    await updateUser({
      id: userData.id,
      ...data,
    });

    // Stored now. Read the account again; when that fails, what was sent is what is stored, and the
    // line still says Saved.
    let user: any = null;
    try {
      user = (await getCurrentUser()).data.user;
      setUserData(user);
      setUser(user);
    } catch (error) {
      console.error("Could not read the profile again after saving:", error);
      setUserData((current: any) => ({ ...current, ...accountOf(data) }));
    }
    const stored = accountOf(user ?? data);
    // What was typed while the request ran stays, and still counts as a change.
    const typed = rebaseValues(accountOf(data), stored, accountOf(profileForm.getValues()));
    profileForm.reset({ ...stored, currentPassword: "" });
    ACCOUNT_FIELDS.forEach((field) => {
      if (typed[field] !== stored[field]) profileForm.setValue(field, typed[field], { shouldDirty: true });
    });
  };

  const onPasswordSubmit = async (data: z.infer<typeof passwordSchema>) => {
    if (!data.newPassword || !data.confirmPassword) {
      toast.info(t("profile.messages.fillPasswords"));

      return;
    }

    try {
      await updateUser({
        id: userData.id,
        password: data.newPassword,
        currentPassword: data.currentPassword,
      });
      toast.success(t("profile.messages.passwordSuccess"));
      passwordForm.reset();
    } catch {
      toast.error(t("profile.errors.passwordFailed"));
    }
  };

  const handleImageChange = async (file: File) => {
    if (!file || !userData?.id) return;

    try {
      const response = await uploadAvatar({ file });
      const updatedUser = response.data;

      setUserData(updatedUser);
      // The answer has the account, not how it signs in.
      setUser({ ...signedIn, ...updatedUser });
      toast.success(t("profile.messages.imageSuccess"));
    } catch {
      toast.error(t("profile.errors.imageFailed"));
    }
  };

  const handleImageRemove = async () => {
    if (!userData?.id) return;

    try {
      const response = await removeAvatar();
      const updatedUser = response.data;

      setUserData(updatedUser);
      // The answer has the account, not how it signs in.
      setUser({ ...signedIn, ...updatedUser });
      toast.success(t("profile.messages.imageRemoved"));
    } catch {
      toast.error(t("profile.errors.imageRemoveFailed"));
    }
  };

  useEffect(() => {
    loadUserData();
  }, [loadUserData]);

  const reload = useCallback(() => {
    setIsLoading(true);
    void loadUserData();
  }, [loadUserData]);

  return {
    isLoading,
    loadError,
    reload,
    userData,
    profileForm,
    passwordForm,
    isNewPasswordVisible,
    isConfirmPasswordVisible,
    setIsNewPasswordVisible,
    setIsConfirmPasswordVisible,
    onProfileSubmit,
    onPasswordSubmit,
    handleImageChange,
    handleImageRemove,
  };
}

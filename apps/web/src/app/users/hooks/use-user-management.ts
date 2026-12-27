"use client";

import { useCallback, useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Resolver, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { useAuth } from "@/contexts/auth-context";
import { useDisclosure } from "@/hooks/use-disclosure";
import { usePasswordMinLength } from "@/hooks/use-password-min-length";
import {
  activateUser,
  deactivateUser,
  deleteUser,
  listUsers,
  registerUser,
  resetUserTwoFactor,
  updateUser,
} from "@/http/endpoints";
import { User } from "@/http/endpoints/auth/types";

const createSchemas = (t: ReturnType<typeof useTranslations>, minLength: number) => ({
  userSchema: z.object({
    firstName: z.string().min(1, t("validation.firstNameRequired")),
    lastName: z.string().min(1, t("validation.lastNameRequired")),
    username: z
      .string()
      .min(3, t("validation.usernameLength"))
      .regex(/^[^\s]+$/, t("validation.usernameSpaces")),
    email: z.string().email(t("validation.invalidEmail")),
    password: z
      .string()
      .min(minLength, t("validation.passwordLength", { min: minLength }))
      .or(z.literal("")),
    storageLimitBytes: z.string().optional(),
    isAdmin: z
      .union([z.enum(["true", "false"]), z.boolean()])
      .transform((val) => (typeof val === "string" ? val === "true" : val))
      .optional(),
  }),
});

export type UserFormData = z.infer<ReturnType<typeof createSchemas>["userSchema"]>;

export function useUserManagement() {
  const t = useTranslations();

  const { userSchema } = createSchemas(t, usePasswordMinLength());
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [deleteModalUser, setDeleteModalUser] = useState<User | null>(null);
  const [statusModalUser, setStatusModalUser] = useState<User | null>(null);
  const [resetModalUser, setResetModalUser] = useState<User | null>(null);

  const { user: currentUser } = useAuth();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { isOpen: isDeleteModalOpen, onOpen: onDeleteModalOpen, onClose: onDeleteModalClose } = useDisclosure();
  const { isOpen: isStatusModalOpen, onOpen: onStatusModalOpen, onClose: onStatusModalClose } = useDisclosure();
  const { isOpen: isResetModalOpen, onOpen: onResetModalOpen, onClose: onResetModalClose } = useDisclosure();

  const formMethods = useForm<UserFormData>({
    resolver: zodResolver(userSchema) as Resolver<UserFormData>,
  });

  const loadUsers = useCallback(async () => {
    try {
      const response = await listUsers();

      setUsers(response.data);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreateUser = () => {
    setModalMode("create");
    setSelectedUser(null);
    formMethods.reset({});
    onOpen();
  };

  const handleEditUser = (user: User) => {
    setModalMode("edit");
    setSelectedUser(user);
    formMethods.reset({
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
      email: user.email,
      isAdmin: user.isAdmin,
      storageLimitBytes: user.storageLimitBytes ? String(user.storageLimitBytes) : "0",
      password: "",
    });
    onOpen();
  };

  /** Each action answers whether it went through, so a page can follow up on it. */
  const onSubmit = async (data: UserFormData): Promise<boolean> => {
    try {
      if (modalMode === "create") {
        await registerUser(data);
        toast.success(t("users.messages.createSuccess"));
      } else {
        if (!selectedUser) return false;
        const { storageLimitBytes, ...rest } = data;
        const limit = Number(storageLimitBytes);
        const updateData = {
          ...rest,
          id: selectedUser.id,
          storageLimitBytes: limit > 0 ? limit : null,
        } as { id: string; storageLimitBytes: number | null } & Partial<typeof rest>;

        if (!data.password || data.password.trim() === "") {
          delete updateData.password;
        }

        await updateUser(updateData);
        toast.success(t("users.messages.updateSuccess"));
      }
      onClose();
      loadUsers();
      return true;
    } catch {
      toast.error(t("users.errors.submitFailed", { mode: t(`users.modes.${modalMode}`) }));
      return false;
    }
  };

  const reloadUsers = useCallback(() => {
    setIsLoading(true);
    loadUsers();
  }, [loadUsers]);

  /** Promote to administrator or back to a regular user, without opening the form. */
  const handleToggleAdmin = async (user: User) => {
    try {
      await updateUser({ id: user.id, isAdmin: !user.isAdmin });
      toast.success(t("users.messages.updateSuccess"));
      loadUsers();
    } catch {
      toast.error(t("users.errors.submitFailed", { mode: t("users.modes.edit") }));
    }
  };

  const handleDeleteUser = async (): Promise<boolean> => {
    if (!deleteModalUser) return false;

    try {
      await deleteUser(deleteModalUser.id);
      toast.success(t("users.messages.deleteSuccess"));
      loadUsers();
      onDeleteModalClose();
      return true;
    } catch {
      toast.error(t("users.errors.deleteFailed"));
      return false;
    }
  };

  const handleToggleUserStatus = async (): Promise<boolean> => {
    if (!statusModalUser) return false;

    try {
      if (statusModalUser.isActive) {
        await deactivateUser(statusModalUser.id);
        toast.success(t("users.messages.deactivateSuccess"));
      } else {
        await activateUser(statusModalUser.id);
        toast.success(t("users.messages.activateSuccess"));
      }
      loadUsers();
      onStatusModalClose();
      return true;
    } catch {
      toast.error(t("users.errors.statusUpdateFailed"));
      return false;
    }
  };

  /** An administrator switches off the two step sign in of somebody who lost the phone. */
  const handleResetTwoFactor = async (): Promise<boolean> => {
    if (!resetModalUser) return false;

    try {
      await resetUserTwoFactor(resetModalUser.id);
      toast.success(t("users.twoFactorReset.done"));
      loadUsers();
      onResetModalClose();
      return true;
    } catch {
      toast.error(t("users.twoFactorReset.failed"));
      return false;
    }
  };

  return {
    users,
    isLoading,
    loadError,
    reloadUsers,
    currentUser,
    selectedUser,
    deleteModalUser,
    statusModalUser,
    resetModalUser,
    modals: {
      isOpen,
      onOpen,
      onClose,
      modalMode,
      isDeleteModalOpen,
      onDeleteModalOpen,
      onDeleteModalClose,
      isStatusModalOpen,
      onStatusModalOpen,
      onStatusModalClose,
      setDeleteModalUser,
      setStatusModalUser,
      isResetModalOpen,
      onResetModalOpen,
      onResetModalClose,
      setResetModalUser,
    },
    handleCreateUser,
    handleEditUser,
    handleDeleteUser,
    handleToggleUserStatus,
    handleToggleAdmin,
    handleResetTwoFactor,
    onSubmit,
    formMethods,
  };
}

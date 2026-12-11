import { UseFormReturn } from "react-hook-form";

import { User } from "@/http/endpoints/auth/types";
import { UserFormData } from "../hooks/use-user-management";

export interface UserDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onConfirm: () => Promise<unknown>;
}

export interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  modalMode: "create" | "edit";
  selectedUser: User | null;
  formMethods: UseFormReturn<UserFormData>;
  onSubmit: (data: UserFormData) => Promise<unknown>;
}

export interface UserManagementModalsProps {
  modals: {
    isOpen: boolean;
    onClose: () => void;
    modalMode: "create" | "edit";
    isDeleteModalOpen: boolean;
    onDeleteModalClose: () => void;
    isStatusModalOpen: boolean;
    onStatusModalClose: () => void;
    isResetModalOpen: boolean;
    onResetModalClose: () => void;
  };
  selectedUser: User | null;
  deleteModalUser: User | null;
  statusModalUser: User | null;
  resetModalUser: User | null;
  onResetTwoFactor: () => Promise<unknown>;
  onSubmit: (data: UserFormData) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
  onToggleStatus: () => Promise<unknown>;
  formMethods: UseFormReturn<UserFormData>;
}

export interface UserStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onConfirm: () => Promise<unknown>;
}

export interface UserResetTwoFactorModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onConfirm: () => Promise<unknown>;
}

export interface UsersHeaderProps {
  onCreateUser: () => void;
  onGenerateInvite: () => void;
}

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  image: string | null;
}

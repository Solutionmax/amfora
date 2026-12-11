import type { AxiosRequestConfig, AxiosResponse } from "axios";

import apiInstance from "@/config/api";
import type { User } from "@/http/endpoints/auth/types";
import type { Group, GroupMember } from "@/http/endpoints/groups";

type Options = AxiosRequestConfig;

export type LimitSource = "own" | "group" | "default";

/** A user as the users list has them: with storage against the limit that applies and the last sign in. */
export interface ListedUser extends User {
  storageUsedBytes?: number;
  effectiveStorageLimitBytes?: number;
  storageLimitSource?: LimitSource;
  lastSignInAt?: string | null;
}

export interface UserOverview {
  user: {
    id: string;
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    image: string | null;
    isAdmin: boolean;
    isActive: boolean;
    createdAt: string;
  };
  storage: {
    usedBytes: number;
    sharedBytes: number;
    receivedBytes: number;
    limitBytes: number | null;
    limitSource: LimitSource;
    ownLimitBytes: number | null;
    groupLimitBytes: number | null;
    defaultLimitBytes: number;
  };
  counts: { files: number; folders: number; openShares: number; openReceiveLinks: number; secrets: number };
  signIn: {
    hasPassword: boolean;
    twoFactorEnabled: boolean;
    passkeys: { id: string; name: string; createdAt: string; lastUsedAt: string | null }[];
    providers: { id: string; name: string; linkedAt: string }[];
    lastSignInAt: string | null;
    lastSignInPlace: string | null;
  };
  groups: { id: string; name: string; memberCount: number }[];
}

export interface AdminGroup extends Group {
  storageLimitBytes?: number | null;
}

export interface GroupDetail extends AdminGroup {
  members: (GroupMember & { storageUsedBytes: number })[];
  storedBytes: number;
  shares: {
    id: string;
    name: string | null;
    creator: { firstName: string; lastName: string } | null;
    expiration: string | null;
    createdAt: string;
  }[];
}

export interface MailPreviewDraft {
  appName?: string;
  color?: string;
  footerLine?: string;
  showCredit?: boolean;
}

export const listAdminUsers = (options?: Options): Promise<AxiosResponse<ListedUser[]>> =>
  apiInstance.get("/api/users/list", options);

export const getUserOverview = (id: string, options?: Options): Promise<AxiosResponse<UserOverview>> =>
  apiInstance.get(`/api/users/overview/${encodeURIComponent(id)}`, options);

export const sendResetLink = (id: string, options?: Options): Promise<AxiosResponse<{ success: boolean }>> =>
  apiInstance.post(`/api/users/reset-link/${encodeURIComponent(id)}`, {}, options);

export const listAdminGroups = (options?: Options): Promise<AxiosResponse<{ groups: AdminGroup[] }>> =>
  apiInstance.get("/api/groups", options);

export const getGroupDetail = (id: string, options?: Options): Promise<AxiosResponse<{ group: GroupDetail }>> =>
  apiInstance.get(`/api/groups/${encodeURIComponent(id)}`, options);

export const setGroupStorageLimit = (
  id: string,
  storageLimitBytes: number | null,
  options?: Options
): Promise<AxiosResponse<{ group: AdminGroup }>> =>
  apiInstance.patch(`/api/groups/${encodeURIComponent(id)}`, { storageLimitBytes }, options);

export const previewMail = (
  draft: MailPreviewDraft,
  options?: Options
): Promise<AxiosResponse<{ subject: string; html: string }>> =>
  apiInstance.post("/api/app/mail-preview", draft, options);

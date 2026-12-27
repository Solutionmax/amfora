import type { AxiosRequestConfig } from "axios";

import apiInstance from "@/config/api";
import type {
  CheckHealthResult,
  CheckUploadAllowedParams,
  CheckUploadAllowedResult,
  GetAppInfoResult,
  GetDiskSpaceResult,
  GetSystemInfoResult,
  RemoveLogoResult,
  UploadLogoBody,
  UploadLogoResult,
} from "./types";

/**
 * Get application base information
 * @summary Get application base information
 */
export const getAppInfo = <TData = GetAppInfoResult>(options?: AxiosRequestConfig): Promise<TData> => {
  return apiInstance.get(`/api/app/info`, options);
};

/**
 * Get system information including storage provider
 * @summary Get system information
 */
export const getSystemInfo = <TData = GetSystemInfoResult>(options?: AxiosRequestConfig): Promise<TData> => {
  return apiInstance.get(`/api/app/system-info`, options);
};

/**
 * Upload a new app logo (admin only)
 * @summary Upload app logo
 */
export const uploadLogo = <TData = UploadLogoResult>(
  uploadLogoBody: UploadLogoBody,
  options?: AxiosRequestConfig
): Promise<TData> => {
  const formData = new FormData();

  if (uploadLogoBody.file !== undefined) {
    formData.append("file", uploadLogoBody.file as Blob);
  }

  return apiInstance.post(`/api/app/upload-logo`, formData, {
    ...options,
    headers: {
      ...options?.headers,
      "Content-Type": "multipart/form-data",
    },
  });
};

/**
 * Remove the current app logo (admin only)
 * @summary Remove app logo
 */
export const removeLogo = <TData = RemoveLogoResult>(options?: AxiosRequestConfig): Promise<TData> => {
  return apiInstance.delete(`/api/app/remove-logo`, options);
};

/**
 * Returns the health status of the API
 * @summary Check API Health
 */
export const checkHealth = <TData = CheckHealthResult>(options?: AxiosRequestConfig): Promise<TData> => {
  return apiInstance.get(`/api/app/health`, options);
};

/**
 * Get server disk space information
 * @summary Get server disk space information
 */
export const getDiskSpace = <TData = GetDiskSpaceResult>(options?: AxiosRequestConfig): Promise<TData> => {
  return apiInstance.get(`/api/app/disk-space`, options);
};

/**
 * Check if file upload is allowed based on available space (fileSize in bytes)
 * @summary Check if file upload is allowed
 */
export const checkUploadAllowed = <TData = CheckUploadAllowedResult>(
  params: CheckUploadAllowedParams,
  options?: AxiosRequestConfig
): Promise<TData> => {
  return apiInstance.get(`/api/app/check-upload`, {
    ...options,
    params: { ...params, ...options?.params },
  });
};

export type TestSmtpConnectionResult = { success: boolean; message: string; to: string };

export interface TestSmtpConnectionBody {
  smtpConfig?: {
    smtpEnabled: string;
    smtpHost: string;
    smtpPort: string;
    smtpUser: string;
    smtpPass: string;
    smtpSecure: string;
    smtpNoAuth: string;
    smtpTrustSelfSigned: string;
    smtpFromName: string;
    smtpFromEmail: string;
  };
}

export const testSmtpConnection = (
  body?: TestSmtpConnectionBody,
  options?: AxiosRequestConfig
): Promise<{ data: TestSmtpConnectionResult }> => {
  return apiInstance.post(`/api/app/test-smtp`, body || {}, options);
};

/** Admin-uploaded images, each served publicly from `/api/app/<kind>`. */
export type BrandingImageKind = "background" | "share-cover" | "link-preview";

export const uploadBrandingImage = (
  kind: BrandingImageKind,
  file: File,
  options?: AxiosRequestConfig
): Promise<{ data: { message: string } }> => {
  const formData = new FormData();
  formData.append("file", file);
  return apiInstance.post(`/api/app/${kind}`, formData, {
    ...options,
    headers: { "Content-Type": "multipart/form-data", ...options?.headers },
  });
};

export const removeBrandingImage = (
  kind: BrandingImageKind,
  options?: AxiosRequestConfig
): Promise<{ data: { message: string } }> => {
  return apiInstance.delete(`/api/app/${kind}`, options);
};

export const uploadBackground = (file: File, options?: AxiosRequestConfig) =>
  uploadBrandingImage("background", file, options);

export const removeBackground = (options?: AxiosRequestConfig) => removeBrandingImage("background", options);

export const activateBrandpack = (
  token: string,
  options?: AxiosRequestConfig
): Promise<{ data: { brandpack: { organisation: string; issuedAt: string } } }> => {
  return apiInstance.put(`/api/app/brandpack`, { token }, options);
};

export const removeBrandpack = (options?: AxiosRequestConfig): Promise<{ data: { message: string } }> => {
  return apiInstance.delete(`/api/app/brandpack`, options);
};

"use client";

import { useEffect, useState } from "react";

import { getAuthConfig } from "@/http/endpoints";

/** What the server starts with, until it has answered. The server has the last word anyway. */
const DEFAULT_MIN_LENGTH = 8;

/** The shortest new password, as an administrator set it. */
export function usePasswordMinLength(): number {
  const [minLength, setMinLength] = useState(DEFAULT_MIN_LENGTH);

  useEffect(() => {
    let cancelled = false;
    getAuthConfig()
      .then(({ data }) => {
        if (!cancelled && data.passwordMinLength) setMinLength(data.passwordMinLength);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return minLength;
}

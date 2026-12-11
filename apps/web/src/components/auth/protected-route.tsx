"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/contexts/auth-context";
import { LoadingScreen } from "../layout/loading-screen";

type ProtectedRouteProps = {
  children: ReactNode;
  requireAdmin?: boolean;
};

export function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { isAuthenticated, isAdmin } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated === false) {
      router.replace("/login");
    } else if (isAuthenticated === true && requireAdmin && isAdmin === false) {
      router.replace("/dashboard");
    }
  }, [isAuthenticated, isAdmin, requireAdmin, router]);

  // Read straight from the sign in state, so a page opened from the menu shows at once
  // instead of a wait screen for one frame. Still unknown, or on the way out: the quiet wait.
  if (isAuthenticated !== true || (requireAdmin && isAdmin !== true)) {
    return <LoadingScreen />;
  }

  return <>{children}</>;
}

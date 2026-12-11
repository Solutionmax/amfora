"use client";

import { createContext, useContext, useEffect, useState } from "react";

import { fetchAppInfo } from "@/contexts/app-info-context";
import { useNotificationStore } from "@/hooks/use-notifications";
import { getCurrentUser } from "@/http/endpoints";
import type { User } from "@/http/endpoints/auth/types";

type AuthUser = Omit<User, "isAdmin">;

type AuthContextType = {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  isAuthenticated: boolean | null;
  setIsAuthenticated: (value: boolean) => void;
  isAdmin: boolean | null;
  setIsAdmin: (value: boolean) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  setUser: () => {},
  isAuthenticated: null,
  setIsAuthenticated: () => {},
  isAdmin: null,
  setIsAdmin: () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  const logout = () => {
    useNotificationStore.getState().clear(); // the next user never sees this one's count
    setUser(null);
    setIsAdmin(false);
    setIsAuthenticated(false);
  };

  useEffect(() => {
    let isMounted = true;

    const checkAuth = async () => {
      try {
        // Both at once: one wait instead of two before the first page shows. Without a
        // session the user call fails, which reads the same as signed out.
        const [appInfoResponse, response] = await Promise.all([fetchAppInfo(), getCurrentUser().catch(() => null)]);
        const appInfo = appInfoResponse.data;

        if (!isMounted) return;

        if (appInfo.firstUserAccess) {
          setUser(null);
          setIsAdmin(false);
          setIsAuthenticated(false);
          return;
        }

        if (!response?.data?.user) {
          setUser(null);
          setIsAdmin(false);
          setIsAuthenticated(false);
          return;
        }

        const { isAdmin, ...userData } = response.data.user;

        setUser(userData);
        setIsAdmin(isAdmin);
        setIsAuthenticated(true);
      } catch (err) {
        if (!isMounted) return;

        console.error(err);
        setUser(null);
        setIsAdmin(false);
        setIsAuthenticated(false);
      }
    };

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        isAuthenticated,
        setIsAuthenticated,
        isAdmin,
        setIsAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

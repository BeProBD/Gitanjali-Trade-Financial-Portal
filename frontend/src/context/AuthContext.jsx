import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, setStoredAuth, getStoredAuth } from "@/lib/api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredAuth()?.user || null);
  const [loading, setLoading] = useState(false);

  // Verify the token still works on first mount
  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth?.access_token) return;
    api.get("/auth/me")
      .then((r) => { setUser(r.data); setStoredAuth({ ...auth, user: r.data }); })
      .catch(() => { setStoredAuth(null); setUser(null); });
  }, []);

  const login = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", { email, password });
      setStoredAuth(data);
      setUser(data.user);
      return data.user;
    } finally { setLoading(false); }
  }, []);

  const logout = useCallback(async () => {
    try { await api.post("/auth/logout"); } catch { /* network error — still log out locally */ }
    setStoredAuth(null);
    setUser(null);
  }, []);

  const can = useCallback((roles) => {
    if (!user) return false;
    if (!roles || roles.length === 0) return true;
    return roles.includes(user.role);
  }, [user]);

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout, can }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);

export const ROLES = {
  SUPER_ADMIN: "super_admin",
  BRANCH_ADMIN: "branch_admin",
  EDITOR: "editor",
};

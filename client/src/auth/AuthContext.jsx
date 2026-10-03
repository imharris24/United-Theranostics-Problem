import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { AuthContext } from "./context.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const sessionRef = useRef(0);
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    const epoch = sessionRef.current;
    const isCurrent = () => !cancelled && sessionRef.current === epoch;

    api
      .get("/auth/me")
      .then((res) => {
        if (isCurrent()) setUser(res.data.data.user);
      })
      .catch(() => {
        if (isCurrent()) setUser(null);
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email, password) => {
      const res = await api.post("/auth/login", { email, password });
      sessionRef.current += 1;
      queryClient.clear();
      setUser(res.data.data.user);
      setLoading(false);
      return res.data.data.user;
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    sessionRef.current += 1;
    await api.post("/auth/logout").catch(() => undefined);
    queryClient.clear();
    setUser(null);
    setLoading(false);
  }, [queryClient]);

  const value = useMemo(
    () => ({ user, loading, login, logout }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

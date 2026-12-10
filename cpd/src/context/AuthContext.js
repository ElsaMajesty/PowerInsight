// 登录态（内存保持：关掉 App 需要重新登录，答辩演示最简单，也不落盘明文）
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { login as loginApi } from '../api/data';

const AuthContext = createContext({
  user: null,
  token: null,
  signingIn: false,
  error: null,
  signIn: async () => {},
  signOut: () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState(null);

  const signIn = useCallback(async (username, password) => {
    setSigningIn(true);
    setError(null);
    try {
      const res = await loginApi(username.trim(), password);
      setUser(res.user || { username });
      setToken(res.token || null);
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    setToken(null);
    setError(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, signingIn, error, signIn, signOut }),
    [user, token, signingIn, error, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
// 登录态（内存保持：关掉 App 需要重新登录，不落盘明文）
// 支持登录 / 注册 / 改密 / 退出；token 存在内存并附在请求头上。
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import {
  me as readSession,
  login as loginApi,
  register as registerApi,
  logout as logoutApi,
  changePassword as changePasswordApi,
} from '../api/data';

const AuthContext = createContext({
  user: null,
  token: null,
  signingIn: false,
  error: null,
  signIn: async () => {},
  signUp: async () => {},
  changePassword: async () => {},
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

  const signUp = useCallback(async (username, password, displayName) => {
    setSigningIn(true);
    setError(null);
    try {
      const res = await registerApi(username.trim(), password, (displayName || '').trim());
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

  const changePassword = useCallback(
    async (oldPassword, newPassword) => {
      const res = await changePasswordApi(token, oldPassword, newPassword);
      if (res?.token) setToken(res.token);
      if (res?.user) setUser(res.user);
      return res;
    },
    [token],
  );

  const signOut = useCallback(() => {
    if (token) logoutApi(token).catch(() => {});
    setUser(null);
    setToken(null);
    setError(null);
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    async function validate() {
      try { await readSession(token); }
      catch (error) {
        if (active && error.code === 'AUTH_REQUIRED') signOut();
      }
    }
    const timer = setInterval(validate, 60000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') validate(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [token, signOut]);

  const value = useMemo(
    () => ({ user, token, signingIn, error, signIn, signUp, changePassword, signOut }),
    [user, token, signingIn, error, signIn, signUp, changePassword, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
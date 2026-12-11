import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { dataGet, dataPost } from '../api/dataClient';
import { useAuth } from '../context/AuthContext';
import { appConfig } from '../theme';
import { Card, Row } from './Card';
import GlassControl from './GlassControl';
import GlassSurface from './GlassSurface';
import Segmented from './Segmented';

const { colors, radius } = appConfig;

export function AccountButton({ label, onPress, disabled, primary }) {
  return <GlassControl accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={[styles.button, primary && styles.primary, disabled && styles.dim]}>
    <GlassSurface radius={13} tinted={primary} />
    <Text style={[styles.label, primary && styles.white]}>{label}</Text>
  </GlassControl>;
}

function Field({ label, password, nextPassword, value, onChange }) {
  return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.muted}
    secureTextEntry={password} autoCapitalize="none" autoCorrect={false}
    autoComplete={nextPassword ? 'new-password' : password ? 'current-password' : 'off'}
    value={value} onChangeText={onChange} style={styles.field} />;
}

export function PasswordForm({ required = false }) {
  const { changePassword, signOut } = useAuth();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!current || password.length < 8 || password !== confirm) {
      setFeedback({ text: 'Enter the current password and matching new passwords of at least 8 characters.' });
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, password);
      setCurrent(''); setPassword(''); setConfirm('');
      setFeedback({ ok: true, text: 'Password changed. Previous sessions were signed out.' });
    } catch (error) {
      setFeedback({ text: error.message });
    } finally {
      setBusy(false);
    }
  }

  return <Card title={required ? 'Set a permanent password' : 'Change password'}
    subtitle={required ? 'Enter the temporary password issued by your administrator.' : undefined}>
    <Field label="Current password" password value={current} onChange={setCurrent} />
    <Field label="New password" password nextPassword value={password} onChange={setPassword} />
    <Field label="Confirm new password" password nextPassword value={confirm} onChange={setConfirm} />
    <AccountButton label="Update password" primary disabled={busy} onPress={save} />
    {!!feedback && <Text accessibilityRole="alert" style={[styles.message, feedback.ok && styles.success]}>{feedback.text}</Text>}
    {required && <AccountButton label="Sign out" onPress={signOut} />}
  </Card>;
}

function UserManagement() {
  const { token } = useAuth();
  const [users, setUsers] = useState([]);
  const [mode, setMode] = useState('create');
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [display, setDisplay] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    dataGet('/api/admin/users', {}, token)
      .then(result => { if (active) setUsers(result.users); })
      .catch(error => { if (active) setFeedback({ text: error.message }); });
    return () => { active = false; };
  }, [token]);

  async function save() {
    if (password.length < 8 || (mode === 'create' ? !name.trim() : !selected)) {
      setFeedback({ text: 'Enter an account and a temporary password of at least 8 characters.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (mode === 'create') {
        await dataPost('/api/admin/users', { username: name.trim(), displayName: display.trim(), password }, token);
        setName(''); setDisplay('');
      } else {
        await dataPost('/api/admin/users/reset-password', { username: selected, password }, token);
      }
      setPassword('');
      setFeedback({ ok: true, text: mode === 'create' ? 'Account created.' : 'Password reset and previous sessions signed out.' });
      const result = await dataGet('/api/admin/users', {}, token);
      setUsers(result.users);
    } catch (error) {
      setFeedback({ text: error.message });
    } finally {
      setBusy(false);
    }
  }

  const options = users.filter(user => user.role !== 'admin').map(user => ({ key: user.username, label: user.displayName || user.username }));
  return <Card title="User management" subtitle="New accounts and resets require a permanent password at the next sign-in.">
    <Segmented options={[{ key: 'create', label: 'Create user' }, { key: 'reset', label: 'Reset password' }]}
      value={mode} onChange={value => { setMode(value); setPassword(''); setFeedback(null); }} />
    {mode === 'create' ? <>
      <Field label="New username" value={name} onChange={setName} />
      <Field label="Display name (optional)" value={display} onChange={setDisplay} />
    </> : options.length > 0
      ? <Segmented options={options} value={selected} onChange={setSelected} />
      : <Text style={styles.label}>No regular users yet.</Text>}
    <Field label="Temporary password" password nextPassword value={password} onChange={setPassword} />
    <AccountButton label={mode === 'create' ? 'Create account' : 'Reset selected account'} primary disabled={busy} onPress={save} />
    {!!feedback && <Text accessibilityRole="alert" style={[styles.message, feedback.ok && styles.success]}>{feedback.text}</Text>}
    {users.map(user => <Row key={user.username} label={user.username}
      value={user.role === 'admin' ? 'Administrator' : user.mustChangePassword ? 'Temporary password' : 'Viewer'} />)}
  </Card>;
}

export default function AccountSettings() {
  const { user } = useAuth();
  return <>
    <Card title="Account and security">
      <Row label="Username" value={user.username} />
      <Row label="Role" value={user.role === 'admin' ? 'Administrator' : 'Viewer'} />
    </Card>
    <PasswordForm />
    {user.role === 'admin' && <UserManagement />}
  </>;
}

const styles = StyleSheet.create({
  field: { minHeight: 44, borderRadius: radius, borderColor: colors.border, borderWidth: 1,
    backgroundColor: '#ffffffbb', marginBottom: 8, paddingHorizontal: 12, color: colors.text },
  button: { minHeight: 38, marginBottom: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13, borderWidth: 1,
    borderColor: '#cbd9ee', backgroundColor: '#eaf3ffaa', justifyContent: 'center', alignItems: 'center' },
  primary: { borderColor: colors.primary, backgroundColor: colors.primary },
  label: { color: colors.text, fontWeight: '600' },
  white: { color: '#fff' },
  dim: { opacity: 0.55 },
  message: { marginVertical: 6, color: colors.bad },
  success: { color: colors.good },
});

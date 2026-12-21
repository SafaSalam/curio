import { isEmail, passwordProblem } from '@curio/utils';
import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Button, Empty, Sans, Screen, Title, useAppTheme } from '../src/components/ui';
import { siteUrl, useCurio } from '../src/curio';
import { fonts } from '../src/theme';

export default function AuthScreen() {
  const { supabase } = useCurio();
  const t = useAppTheme();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!supabase) {
    return (
      <Screen>
        <Empty title="Accounts aren’t set up">
          This build runs in guest mode. Your reading is kept on this phone.
        </Empty>
        <Button label="Back" onPress={() => router.back()} />
      </Screen>
    );
  }

  const submit = async () => {
    setMessage(null);
    if (!isEmail(email)) return setMessage({ error: true, text: 'Enter a valid email address.' });
    if (mode === 'signup') {
      const problem = passwordProblem(password);
      if (problem) return setMessage({ error: true, text: problem });
    }
    setBusy(true);
    try {
      const { data, error } =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({
              email,
              password,
              options: siteUrl ? { emailRedirectTo: `${siteUrl}/auth/callback` } : undefined,
            });
      if (error) throw error;
      if (data.session) router.back();
      else
        setMessage({
          error: false,
          text: 'Check your inbox to confirm your email, then sign in here.',
        });
    } catch (e) {
      setMessage({ error: true, text: e instanceof Error ? e.message : 'Could not sign in' });
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!isEmail(email))
      return setMessage({ error: true, text: 'Enter your email address first.' });
    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      siteUrl ? { redirectTo: `${siteUrl}/auth/update-password` } : undefined,
    );
    setMessage(
      error
        ? { error: true, text: error.message }
        : { error: false, text: 'If that address has an account, a reset link is on its way.' },
    );
  };

  const input = {
    borderWidth: 1,
    borderColor: t.rule,
    backgroundColor: t.surface,
    color: t.text,
    borderRadius: 6,
    paddingHorizontal: 12,
    minHeight: 44,
    fontFamily: fonts.sans,
    fontSize: 16,
  };
  return (
    <Screen>
      <Title>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Title>
      <Sans muted style={{ marginTop: 8 }}>
        Sync lessons, progress and your library across devices. Anything you read as a guest comes
        with you.
      </Sans>
      <Sans
        style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginTop: 22, marginBottom: 6 }}
      >
        Email
      </Sans>
      <TextInput
        style={input}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        accessibilityLabel="Email"
      />
      <Sans
        style={{ fontFamily: fonts.sansSemibold, fontSize: 13, marginTop: 14, marginBottom: 6 }}
      >
        Password
      </Sans>
      <TextInput
        style={input}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
        textContentType={mode === 'signin' ? 'password' : 'newPassword'}
        accessibilityLabel="Password"
      />
      {message ? (
        <Sans style={{ marginTop: 12, color: message.error ? t.danger : t.success }}>
          {message.text}
        </Sans>
      ) : null}
      <View style={{ marginTop: 20, gap: 8, alignItems: 'flex-start' }}>
        <Button
          label={mode === 'signin' ? 'Sign in' : 'Create account'}
          disabled={busy}
          onPress={submit}
        />
        <Button
          variant="ghost"
          label={mode === 'signin' ? 'New here? Create an account' : 'I already have an account'}
          onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
        />
        {mode === 'signin' ? (
          <Button variant="ghost" small label="Forgot password?" onPress={reset} />
        ) : null}
        <Button variant="ghost" small label="Continue as a guest" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import { deviceTimeZone } from '@curio/scheduling';
import { isEmail, passwordProblem } from '@curio/utils';
import { AuthShell, Field, GoogleButton } from '@/components/AuthForm';
import { useCurio, useStoreState } from '@/lib/curio';

export default function SignUpPage() {
  const { supabase, store } = useCurio();
  const state = useStoreState(store);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (!isEmail(email)) return setError('Enter a valid email address.');
    const pw = passwordProblem(password);
    if (pw) return setError(pw);
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          timezone: state?.prefs.timezone ?? deviceTimeZone(),
          display_name: state?.prefs.displayName ?? undefined,
        },
      },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (!data.session) setSent(true);
  };

  if (sent) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle={`We sent a confirmation link to ${email}. Open it on this device to finish creating your account.`}
      >
        <Link href="/" className="c-btn c-btn--secondary no-underline">
          Keep reading meanwhile
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Sync lessons, progress and your library. Anything you've read as a guest comes with you."
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          aria-describedby="pw-help"
        />
        <p id="pw-help" className="c-help">
          At least 8 characters, with a letter and a number.
        </p>
        {error ? (
          <p className="c-error-text" role="alert">
            {error}
          </p>
        ) : null}
        <button className="c-btn c-btn--primary" disabled={busy}>
          {busy ? 'Creating…' : 'Create account'}
        </button>
        <GoogleButton />
        <p className="font-sans text-[14px]">
          Already have one? <Link href="/auth/signin">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}

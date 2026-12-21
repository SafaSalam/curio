'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { isEmail } from '@curio/utils';
import { AuthShell, Field, GoogleButton } from '@/components/AuthForm';
import { useCurio } from '@/lib/curio';

export default function SignInPage() {
  const { supabase } = useCurio();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (!isEmail(email)) return setError('Enter a valid email address.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error)
      return setError(
        error.message === 'Invalid login credentials'
          ? 'That email and password don’t match.'
          : error.message,
      );
    router.push('/');
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to sync your lessons across devices.">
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error ? (
          <p className="c-error-text" role="alert">
            {error}
          </p>
        ) : null}
        <button className="c-btn c-btn--primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <GoogleButton />
        <div className="flex justify-between font-sans text-[14px]">
          <Link href="/auth/reset">Forgot password?</Link>
          <Link href="/auth/signup">Create an account</Link>
        </div>
      </form>
    </AuthShell>
  );
}

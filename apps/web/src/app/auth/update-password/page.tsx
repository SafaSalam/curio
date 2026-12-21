'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { passwordProblem } from '@curio/utils';
import { AuthShell, Field } from '@/components/AuthForm';
import { useCurio } from '@/lib/curio';

export default function UpdatePasswordPage() {
  const { supabase, user, authReady } = useCurio();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    router.push('/settings#account');
  };

  return (
    <AuthShell title="Choose a new password">
      {authReady && !user ? (
        <p className="c-alert c-alert--error" role="alert">
          This link has expired or was already used. Request a new reset email.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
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
            Update password
          </button>
        </form>
      )}
    </AuthShell>
  );
}

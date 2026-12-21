'use client';

import { useState } from 'react';
import { isEmail } from '@curio/utils';
import { AuthShell, Field } from '@/components/AuthForm';
import { useCurio } from '@/lib/curio';

export default function ResetPage() {
  const { supabase } = useCurio();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (!isEmail(email)) return setError('Enter a valid email address.');
    setState('busy');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/update-password`,
    });
    // Same message either way so the form doesn't reveal which emails have accounts.
    if (error && !/rate limit/i.test(error.message)) console.warn(error.message);
    setState('sent');
  };

  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link to choose a new one.">
      {state === 'sent' ? (
        <p className="c-alert c-alert--success" role="status">
          If an account exists for {email}, a reset link is on its way.
        </p>
      ) : (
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
          {error ? (
            <p className="c-error-text" role="alert">
              {error}
            </p>
          ) : null}
          <button className="c-btn c-btn--primary" disabled={state === 'busy'}>
            Send reset link
          </button>
        </form>
      )}
    </AuthShell>
  );
}

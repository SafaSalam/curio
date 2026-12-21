'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LoadingState } from '@curio/ui';
import { useCurio } from '@/lib/curio';

/** OAuth / email-confirmation landing page. supabase-js exchanges the PKCE code automatically. */
export default function CallbackPage() {
  const { supabase, user, authReady } = useCurio();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('error_description');
    if (err) setError(err);
  }, []);
  useEffect(() => {
    if (authReady && user) router.replace('/');
  }, [authReady, user, router]);
  useEffect(() => {
    if (!supabase) return;
    const t = window.setTimeout(
      () => setError((e) => e ?? 'Sign-in did not complete. Please try again.'),
      10_000,
    );
    return () => window.clearTimeout(t);
  }, [supabase]);

  return (
    <div className="page max-w-[520px] pt-14">
      {error ? (
        <p className="c-alert c-alert--error" role="alert">
          {error}
        </p>
      ) : (
        <LoadingState label="Signing you in" />
      )}
    </div>
  );
}

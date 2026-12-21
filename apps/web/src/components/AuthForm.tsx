'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState } from '@curio/ui';
import { useCurio } from '@/lib/curio';

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { supabase } = useCurio();
  return (
    <div className="page pt-14 max-w-[460px]">
      <h1 className="page-title text-[40px]">{title}</h1>
      {subtitle ? <p className="c-dek mt-3 text-[18px]">{subtitle}</p> : null}
      <div className="mt-8">
        {supabase ? (
          children
        ) : (
          <EmptyState
            title="Accounts aren't enabled here"
            action={
              <Link href="/" className="c-btn c-btn--primary no-underline">
                Keep reading as a guest
              </Link>
            }
          >
            This deployment has no Supabase project configured, so Curio runs in guest mode on this
            device.
          </EmptyState>
        )}
      </div>
    </div>
  );
}

export function Field({
  id,
  label,
  ...rest
}: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="c-label">
        {label}
      </label>
      <input id={id} className="c-input" {...rest} />
    </div>
  );
}

export function GoogleButton() {
  const { supabase } = useCurio();
  return (
    <button
      type="button"
      className="c-btn c-btn--secondary w-full"
      onClick={() =>
        supabase?.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: `${window.location.origin}/auth/callback` },
        })
      }
    >
      Continue with Google
    </button>
  );
}

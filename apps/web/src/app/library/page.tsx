import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Library } from '@/components/Library';

export const metadata: Metadata = { title: 'My Library' };

export default function LibraryPage() {
  return (
    <Suspense>
      <Library />
    </Suspense>
  );
}

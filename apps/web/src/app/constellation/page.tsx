import type { Metadata } from 'next';
import { ConstellationPage } from '@/components/ConstellationPage';

export const metadata: Metadata = { title: 'Knowledge Constellation' };

export default function Page() {
  return <ConstellationPage />;
}

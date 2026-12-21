import Link from 'next/link';
import { EmptyState } from '@curio/ui';

export default function NotFound() {
  return (
    <div className="page">
      <EmptyState
        title="This page wandered off"
        action={
          <Link href="/" className="c-btn c-btn--primary no-underline">
            Back to today
          </Link>
        }
      >
        The lesson or page you were looking for doesn&rsquo;t exist.
      </EmptyState>
    </div>
  );
}

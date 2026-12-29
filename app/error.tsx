'use client';

import { Button } from '@/components/ui';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8">
      <h1 className="mb-2 text-2xl">This page could not load</h1>
      <p className="mb-5 text-muted">If this is a new deployment, check that SESSION_SECRET and DATABASE_URL are set. The server log has the exact cause.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}

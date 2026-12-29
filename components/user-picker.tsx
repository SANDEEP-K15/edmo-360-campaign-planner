'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ROLE_LABELS } from '@/lib/auth/users';
import { api, messageOf } from '@/lib/client/api';
import type { User } from '@/lib/domain/types';

function useSignIn() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState('');
  const signIn = async (userId: string) => {
    setError('');
    try {
      await api.signIn(userId);
      startTransition(() => router.refresh());
    } catch (e) {
      setError(messageOf(e));
    }
  };
  return { signIn, refreshing, error };
}

/** First visit: a list of the fictional staff. */
export function UserPicker({ users }: { users: User[] }) {
  const { signIn, refreshing, error } = useSignIn();
  return (
    <div className="space-y-2">
      {users.map((user) => (
        <button
          key={user.id}
          type="button"
          disabled={refreshing}
          onClick={() => signIn(user.id)}
          className="flex w-full items-center justify-between rounded-lg border border-line px-4 py-3 text-left hover:border-brand hover:bg-brand-soft"
        >
          <span>
            <span className="block font-semibold">{user.name}</span>
            <span className="text-sm text-muted">{user.email}</span>
          </span>
          <span className="text-sm text-muted">{ROLE_LABELS[user.role]}</span>
        </button>
      ))}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** In the header: switch role at any time. */
export function UserSwitcher({ users, current }: { users: User[]; current: User }) {
  const { signIn, refreshing, error } = useSignIn();
  return (
    <div>
      <label className="flex items-center gap-2 text-sm">
        <span className="sr-only sm:not-sr-only sm:text-muted">Signed in as</span>
        <select value={current.id} disabled={refreshing} onChange={(e) => signIn(e.target.value)} className="max-w-52 rounded-lg border border-[#8d99a6] bg-white px-2 py-1.5 font-semibold sm:max-w-none">
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name} ({ROLE_LABELS[user.role]})
            </option>
          ))}
        </select>
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

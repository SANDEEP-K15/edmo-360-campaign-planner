import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChatPanel } from '@/components/chat-panel';
import { UserSwitcher } from '@/components/user-picker';
import { getCurrentUser } from '@/lib/auth/current-user';
import { USERS, canUsePlanner } from '@/lib/auth/users';
import './globals.css';

export const metadata: Metadata = {
  title: 'EDMO 360 Campaign Planner',
  description: 'Turn an event brief into approved, ready-to-launch campaigns for Connected University.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const showPlanner = user !== null && canUsePlanner(user);
  return (
    <html lang="en">
      <body>
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
            <Link href="/" className="leading-tight">
              <span className="block font-bold">EDMO 360 Campaign Planner</span>
              <span className="text-xs text-muted">Connected University</span>
            </Link>
            {showPlanner && (
              <nav className="flex gap-1 text-sm font-semibold">
                <Link href="/" className="rounded-lg px-3 py-1.5 hover:bg-canvas">
                  Campaigns
                </Link>
                <Link href="/audit" className="rounded-lg px-3 py-1.5 hover:bg-canvas">
                  Audit log
                </Link>
              </nav>
            )}
            {user && (
              <div className="ml-auto">
                <UserSwitcher users={USERS} current={user} />
              </div>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pt-8 pb-28 sm:px-6">{children}</main>
        {showPlanner && <ChatPanel />}
      </body>
    </html>
  );
}

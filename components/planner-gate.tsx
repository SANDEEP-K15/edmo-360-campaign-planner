import type { ReactNode } from 'react';
import { getCurrentUser } from '@/lib/auth/current-user';
import { USERS, canUsePlanner } from '@/lib/auth/users';
import type { CampaignService } from '@/lib/services/campaign-service';
import { getCampaignService } from '@/lib/services/container';
import { UserPicker } from './user-picker';

/**
 * The page counterpart of `plannerRoute`. Each planner page renders through it, and `render`
 * (which loads the data) only runs for a user who may see the planner.
 */
export async function plannerPage(render: (service: CampaignService) => Promise<ReactNode>): Promise<ReactNode> {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Message title="Who is working today?">
        <p className="mb-5 text-muted">This is a prototype with fictional staff. Pick someone to see the planner as they would.</p>
        <UserPicker users={USERS} />
      </Message>
    );
  }
  if (!canUsePlanner(user)) {
    return (
      <Message title="The planner is for the marketing team">
        <p className="text-muted">
          You are signed in as {user.name}, an admissions advisor. Advisors cannot view or change campaigns, here or through the API. To continue, switch to a marketing user from the menu at the
          top.
        </p>
      </Message>
    );
  }
  return render(getCampaignService());
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8">
      <h1 className="mb-2 text-2xl">{title}</h1>
      {children}
    </div>
  );
}

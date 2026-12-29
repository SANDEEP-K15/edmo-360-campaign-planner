import { describe, expect, it } from 'vitest';
import { parseBrief } from '@/lib/chat/parse-brief';
import { replyTo } from '@/lib/chat/reply';
import { approveAll, makeDraftingCampaign, makeService, NOW } from './helpers';

const parse = (message: string) => {
  const result = parseBrief(message, NOW);
  if (!result.ok) throw new Error(result.problem);
  return result.brief;
};

describe('parseBrief', () => {
  it('understands the example from the assignment', () => {
    expect(parse('Plan a webinar for the Online MBA on Jan 14 with $4,000')).toMatchObject({
      eventType: 'webinar',
      program: 'online-mba',
      startsAt: '2027-01-14T18:00',
      paidBudget: 4000,
      title: 'Online MBA Webinar',
    });
  });

  it('reads optional details', () => {
    expect(parse('Create an open house for computer science targeting high school seniors on 3/5/2027 at 10:30am, $2.5k, 60 registrations')).toMatchObject({
      eventType: 'open_house',
      program: 'bs-computer-science',
      startsAt: '2027-03-05T10:30',
      paidBudget: 2500,
      registrationGoal: 60,
      audience: 'high school seniors',
    });
  });

  it('asks for what is missing instead of guessing', () => {
    const result = parseBrief('Plan a webinar on Jan 14', NOW);
    expect(result).toMatchObject({ ok: false, problem: expect.stringMatching(/program.*budget/) });
  });

  it('rejects impossible and past dates', () => {
    expect(parseBrief('Plan an MBA webinar on Feb 31 with $500', NOW).ok).toBe(false);
    expect(parseBrief('Plan an MBA webinar on Jan 14 2020 with $500', NOW).ok).toBe(false);
  });
});

describe('replyTo', () => {
  it('gives each asset its own confirmation, tied to the revision shown', async () => {
    const campaign = await makeDraftingCampaign(makeService());
    const { proposals } = replyTo('approve everything', campaign, NOW);
    expect(proposals.map((p) => p.action)).toEqual(campaign.assets.map((a) => ({ type: 'approve_asset', campaignId: campaign.id, assetId: a.id, revision: 1 })));
    expect(replyTo('approve the google ad', campaign, NOW).proposals).toHaveLength(1);
  });

  it('offers to launch only when nothing blocks it', async () => {
    const service = makeService();
    const campaign = await makeDraftingCampaign(service);
    expect(replyTo('launch', campaign, NOW).proposals).toEqual([]);
    expect(replyTo('launch', await approveAll(service, campaign.id), NOW).proposals).toHaveLength(1);
  });
});

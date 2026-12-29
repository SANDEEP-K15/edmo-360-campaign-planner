import { describe, expect, it } from 'vitest';
import { EVENT_TYPE_IDS, PROGRAM_IDS } from '@/lib/domain/catalog';
import { recommendOptions } from '@/lib/domain/recommend';
import { makeBrief, makeService, marketer } from './helpers';

describe('recommendOptions', () => {
  it('always gives 4 to 6 options that add up to the budget exactly', () => {
    for (const program of PROGRAM_IDS) {
      for (const eventType of EVENT_TYPE_IDS) {
        for (const paidBudget of [1, 137, 1499, 1500, 4000, 99_999]) {
          const options = recommendOptions(makeBrief({ program, eventType, paidBudget }));
          expect(options.length).toBeGreaterThanOrEqual(4);
          expect(options.length).toBeLessThanOrEqual(6);
          expect(options.reduce((sum, o) => sum + o.budget, 0)).toBe(paidBudget);
          for (const o of options) {
            expect(o.budget).toBeGreaterThanOrEqual(0);
            expect(o.estimatedRegistrations).toBe(Math.floor(o.budget / o.costPerRegistration));
            expect(o.audience && o.rationale).toBeTruthy();
          }
        }
      }
    }
  });

  it('skips LinkedIn for undergraduates and retargeting for small budgets', () => {
    const channels = recommendOptions(makeBrief({ program: 'ba-psychology', paidBudget: 1000 })).map((o) => o.channel);
    expect(channels.sort()).toEqual(['email', 'google_search', 'meta', 'organic_social']);
  });

  it('starts every brief with a plan that can be approved, however small the budget', async () => {
    for (const program of PROGRAM_IDS) {
      for (const paidBudget of [1, 20, 100, 300, 1000, 4000]) {
        const campaign = await makeService().create(marketer, makeBrief({ program, paidBudget }));
        expect(campaign.planBlockers, `${program} $${paidBudget}`).toEqual([]);
      }
    }
  });

  it('leaves out paid channels that could not bring in one registration, and says why', () => {
    const options = recommendOptions(makeBrief({ paidBudget: 20 }));
    expect(options.filter((o) => o.selected).map((o) => o.channel).sort()).toEqual(['email', 'organic_social']);
    expect(options.find((o) => o.channel === 'linkedin')).toMatchObject({ selected: false, budget: 0, rationale: expect.stringContaining('would not cover one registration') });
  });

  it('lists the largest budgets first and the channels it left out last', () => {
    for (const paidBudget of [20, 100, 4000]) {
      const options = recommendOptions(makeBrief({ paidBudget }));
      const budgets = options.map((o) => o.budget);
      expect(budgets).toEqual([...budgets].sort((a, b) => b - a));
      const selected = options.map((o) => o.selected);
      expect(selected.lastIndexOf(true)).toBeLessThan(selected.includes(false) ? selected.indexOf(false) : options.length);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { EVENT_TYPE_IDS, PROGRAM_IDS } from '@/lib/domain/catalog';
import { recommendOptions } from '@/lib/domain/recommend';
import { makeBrief } from './helpers';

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
});

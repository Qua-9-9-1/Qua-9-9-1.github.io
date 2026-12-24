import { describe, it, expect } from 'vitest';
import { fallbackConfig, normalizeConfig } from '../src/types/remoteConfig';

describe('Types : normalizeConfig', () => {
  it('Should keep a complete, well-typed config as is', () => {
    const full = {
      ...fallbackConfig,
      github_user: 'someone',
      work: { ...fallbackConfig.work, status: 'looking_for_job' },
    };
    expect(normalizeConfig(full)).toEqual(full);
  });

  it('Should fill missing or wrongly typed fields from the fallback', () => {
    const config = normalizeConfig({
      github_user: 42,
      pro_title: 'not an object',
      work: { status: 'employed', details: { fr: 'détails' } },
    });
    expect(config.github_user).toBe(fallbackConfig.github_user);
    expect(config.pro_title).toEqual(fallbackConfig.pro_title);
    expect(config.work.status).toBe('employed');
    expect(config.work.from).toBe(fallbackConfig.work.from);
    expect(config.work.details).toEqual({
      fr: 'détails',
      en: fallbackConfig.work.details.en,
    });
  });

  it('Should compare statuses case-insensitively', () => {
    const config = normalizeConfig({
      website_status: 'Maintenance',
      work: { status: ' Looking_For_Job ' },
    });
    expect(config.website_status).toBe('maintenance');
    expect(config.work.status).toBe('looking_for_job');
  });

  it('Should survive garbage (null, array, string)', () => {
    for (const raw of [null, undefined, [], 'oops', 3]) {
      expect(normalizeConfig(raw)).toEqual(fallbackConfig);
    }
  });
});

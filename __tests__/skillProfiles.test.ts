import { describe, it, expect } from 'vitest';
import { skills } from '../src/data/skillsList';
import { SKILL_PROFILES } from '../src/data/skillGraph';

describe('Data : skills graph profiles', () => {
  const known = new Set(
    Object.values(skills).flatMap((list) => list.map((s) => s.name))
  );

  it.each(Object.entries(SKILL_PROFILES))(
    'Profile "%s" only lists technologies from skillsList',
    (_, names) => {
      expect(names.filter((n) => !known.has(n))).toEqual([]);
    }
  );

  it.each(Object.entries(SKILL_PROFILES))(
    'Profile "%s" has no duplicates',
    (_, names) => {
      expect(new Set(names).size).toBe(names.length);
    }
  );
});

import { describe, it, expect } from 'vitest';
import { getTechImage } from '../src/utils/techImage';
import { RadiansToDegrees } from '../src/utils/maths';
import { shuffleArray } from '../src/utils/shuffleArray';

describe('Utils : getTechImage', () => {
  it('Should return the correct path for a standard technology', () => {
    expect(getTechImage('Python')).toBe('techs/python.svg');
    expect(getTechImage('React')).toBe('techs/react.svg');
  });

  it('Should replace spaces with hyphens', () => {
    expect(getTechImage('Tailwind CSS')).toBe('techs/tailwind-css.svg');
    expect(getTechImage('React Native')).toBe('techs/react-native.svg');
  });

  it('Should remove periods from the name', () => {
    expect(getTechImage('Node.js')).toBe('techs/nodejs.svg');
    expect(getTechImage('Vue.js')).toBe('techs/vuejs.svg');
  });

  it('Should respect the exceptions dictionary', () => {
    expect(getTechImage('C++')).toBe('techs/cpp.svg');
    expect(getTechImage('C#')).toBe('techs/csharp.svg');
    expect(getTechImage('.NET')).toBe('techs/dotnet.svg');
  });

  it('Should keep .webp for logos without an SVG version', () => {
    expect(getTechImage('Husky')).toBe('techs/husky.webp');
    expect(getTechImage('BIND9')).toBe('techs/bind9.webp');
  });
});

describe('Utils : RadiansToDegrees', () => {
    it('Should convert radians to degrees correctly', () => {
    expect(RadiansToDegrees(Math.PI)).toBeCloseTo(180);
    expect(RadiansToDegrees(Math.PI / 2)).toBeCloseTo(90);
    expect(RadiansToDegrees(Math.PI / 4)).toBeCloseTo(45);
    expect(RadiansToDegrees(0)).toBeCloseTo(0);
    expect(RadiansToDegrees(-Math.PI / 2)).toBeCloseTo(-90);
    });
});

describe('Utils : shuffleArray', () => {
  it('Should return a new array with the same elements', () => {
    const originalArray = [1, 2, 3, 4, 5];
    const shuffledArray = shuffleArray(originalArray);
    expect(shuffledArray).not.toBe(originalArray);
    expect(originalArray).toEqual([1, 2, 3, 4, 5]); // input untouched
    expect([...shuffledArray].sort()).toEqual(originalArray);
  });

  it('Should shuffle the order', () => {
    // 20 elements: identical order has a 1 / 20! chance (the former 5-element
    // check failed once every 120 runs and could break the deploy workflow).
    const originalArray = Array.from({ length: 20 }, (_, i) => i);
    expect(shuffleArray(originalArray)).not.toEqual(originalArray);
  });

    it('Should maintain the same length after shuffling', () => {
      const originalArray = [1, 2, 3, 4, 5];
      const shuffledArray = shuffleArray(originalArray);
      expect(shuffledArray).toHaveLength(originalArray.length);
    });
});

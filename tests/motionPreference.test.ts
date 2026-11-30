/** Settings → "Character animation": phones that ask for reduced motion still show the figures moving. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { settings, updateSettings } from '../src/core/settings';
import { reducedMotion, motionScale, SUBTLE_MOTION_SCALE } from '../src/ui/render/motionPreference';

const device = (reduce: boolean) => vi.stubGlobal('window', { matchMedia: () => ({ matches: reduce }) });
const prior = settings().animation;
afterEach(() => { updateSettings({ animation: prior }); vi.unstubAllGlobals(); });

describe('character animation setting', () => {
  it('follows the device by default: full movement, or calm (never frozen) when the device asks for less', () => {
    expect(settings().animation).toBe('device');
    device(false); expect(reducedMotion()).toBe(false); expect(motionScale()).toBe(1);
    device(true); expect(reducedMotion()).toBe(true); expect(motionScale()).toBe(SUBTLE_MOTION_SCALE);
    expect(SUBTLE_MOTION_SCALE).toBeGreaterThan(0);
  });

  it('Full overrides a device that asks for reduced motion, and Subtle calms a device that does not', () => {
    device(true); updateSettings({ animation: 'full' });
    expect(reducedMotion()).toBe(false); expect(motionScale()).toBe(1);
    device(false); updateSettings({ animation: 'subtle' });
    expect(reducedMotion()).toBe(true); expect(motionScale()).toBe(SUBTLE_MOTION_SCALE);
  });
});

import { describe, expect, it } from 'vitest';
import { SHAMANN_15_TONGUES } from '../../lib/drumConfig';
import {
  createHardLimiterCurve,
  freqForToken,
  LIMITER_CEILING_LINEAR,
} from '../audio/TongueDrumEngine';

describe('TongueDrumEngine audio safety and tuning', () => {
  it('enforces a strict -1 dBFS ceiling on the hard limiter transfer curve', () => {
    const curve = createHardLimiterCurve(1024);
    expect(LIMITER_CEILING_LINEAR).toBeCloseTo(0.89125, 4);

    let maxAbs = 0;
    for (let i = 0; i < curve.length; i += 1) {
      const a = Math.abs(curve[i]!);
      if (a > maxAbs) maxAbs = a;
    }
    expect(maxAbs).toBeLessThanOrEqual(LIMITER_CEILING_LINEAR + 1e-6);
    // Mid-range linear transparency
    const midIdx = Math.floor(curve.length / 2);
    expect(Math.abs(curve[midIdx]!)).toBeLessThan(0.01);
  });

  it('computes accurate Shamann 14" frequencies for all 15 tongues at 440 Hz and 432 Hz', () => {
    expect(SHAMANN_15_TONGUES).toHaveLength(15);
    expect(freqForToken('3.', 440)).toBeCloseTo(164.81, 2);
    expect(freqForToken('6', 440)).toBeCloseTo(440.0, 2);
    expect(freqForToken('3°', 440)).toBeCloseTo(659.25, 2);

    // 432 Hz tuning scales proportionally
    expect(freqForToken('6', 432)).toBeCloseTo(432.0, 2);
    expect(freqForToken('1', 432)).toBeCloseTo(261.63 * (432 / 440), 2);
  });
});

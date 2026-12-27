import { describe, expect, it } from 'vitest';
import { SHAMANN_15_TONGUES } from '../../lib/drumConfig';
import { detectDrumPitchNsdf, matchShamannTongue } from '../pitch/MicPitchEngine';

function synthTongueSignal(freq: number, sampleRate = 44100, length = 4096): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    // Fundamental + characteristic octave overtone + subtle 2.756 cantilever mode
    buf[i] =
      0.5 * Math.sin(2 * Math.PI * freq * t) +
      0.16 * Math.sin(2 * Math.PI * freq * 2.0 * t) +
      0.04 * Math.sin(2 * Math.PI * freq * 2.756 * t);
  }
  return buf;
}

describe('MicPitchEngine NSDF detection for all 15 Shamann 14" tongues', () => {
  it('accurately detects every tongue E3..E5 at 440 Hz', () => {
    for (const tongue of SHAMANN_15_TONGUES) {
      const signal = synthTongueSignal(tongue.freq);
      const res = detectDrumPitchNsdf(signal, 44100, 0.015);
      expect(res.freq).toBeGreaterThan(0);
      expect(res.clarity).toBeGreaterThan(0.8);

      const match = matchShamannTongue(res.freq, { concertPitchHz: 440, toleranceCents: 45 });
      expect(match?.token).toBe(tongue.token);
      expect(Math.abs(match?.cents ?? 99)).toBeLessThan(12);
    }
  });

  it('rejects silence below the noise gate', () => {
    const quiet = new Float32Array(4096).fill(0.001);
    const res = detectDrumPitchNsdf(quiet, 44100, 0.015);
    expect(res.freq).toBe(-1);
  });

  it('supports octave disambiguation when expectedToken is provided', () => {
    // E4 detected when E3 is expected -> resolves safely to 3. (E3)
    const match = matchShamannTongue(329.63, {
      concertPitchHz: 440,
      toleranceCents: 48,
      expectedToken: '3.',
    });
    expect(match?.token).toBe('3.');
  });

  it('adapts cleanly to 432 Hz tuning', () => {
    const a432 = synthTongueSignal(432);
    const res = detectDrumPitchNsdf(a432, 44100, 0.015);
    const match = matchShamannTongue(res.freq, { concertPitchHz: 432, toleranceCents: 35 });
    expect(match?.token).toBe('6');
    expect(Math.abs(match?.cents ?? 99)).toBeLessThan(8);
  });
});

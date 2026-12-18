export const PPQ: number;
export function isOnGrid(beats: number): boolean;
export function toTicks(beats: number): number;
export interface TempoSegment { beat: number; bpm: number }
export function normalizeTempoMap(tempoMap: TempoSegment[] | undefined, fallbackBpm: number): TempoSegment[];
export function bpmAt(segs: TempoSegment[], beat: number): number;
export function beatsToSeconds(segs: TempoSegment[], from: number, to: number): number;
export interface TimelineStep { startBeat: number; seconds: number; bpm: number }
export function buildTimeline(
  notes: ReadonlyArray<{ duration: number }>,
  tempoMap: TempoSegment[] | undefined,
  fallbackBpm: number
): { steps: TimelineStep[]; totalBeats: number; segs: TempoSegment[] };

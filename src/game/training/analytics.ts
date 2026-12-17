import type { ModeId } from './modes';

export interface SessionStats {
  shots: number; hits: number; kills: number; spawned: number; score: number;
  reactions: number[]; killTimes: number[];
  trackTime: number; onTargetTime: number; duration: number;
}
export interface SessionResult {
  mode: ModeId; date: number; duration: number; score: number; kills: number; shots: number; hits: number;
  accuracy: number; hitPercentage: number; avgReaction: number; avgTimeToKill: number; targetsPerMinute: number; onTarget: number | null;
}
export const emptyStats = (): SessionStats => ({ shots: 0, hits: 0, kills: 0, spawned: 0, score: 0, reactions: [], killTimes: [], trackTime: 0, onTargetTime: 0, duration: 0 });
const average = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

export const accuracyOf = (s: SessionStats) => (s.shots ? (s.hits / s.shots) * 100 : 0);

export function summarise(mode: ModeId, s: SessionStats): SessionResult {
  return {
    mode, date: Date.now(), duration: s.duration, score: Math.round(s.score), kills: s.kills, shots: s.shots, hits: s.hits,
    accuracy: accuracyOf(s),
    hitPercentage: s.spawned ? (s.kills / s.spawned) * 100 : 0,
    avgReaction: average(s.reactions) * 1000,
    avgTimeToKill: average(s.killTimes) * 1000,
    targetsPerMinute: s.duration ? (s.kills / s.duration) * 60 : 0,
    onTarget: mode === 'tracking' && s.trackTime ? (s.onTargetTime / s.trackTime) * 100 : null,
  };
}

import React, { useState } from 'react';
import { clearHistory, useGame } from '../stores/game';
import type { SessionResult } from '../game/training/analytics';
import { ModeId, MODES, MODE_IDS } from '../game/training/modes';

export function ResultGrid({ r }: { r: SessionResult }) {
  const items: [string, string][] = [
    ['Score', r.score.toLocaleString()], ['Accuracy', r.accuracy.toFixed(1) + '%'], ['Hit percentage', r.hitPercentage.toFixed(1) + '%'],
    ['Targets destroyed', String(r.kills)], ['Targets / min', r.targetsPerMinute.toFixed(1)],
    ['Avg reaction', r.avgReaction ? Math.round(r.avgReaction) + ' ms' : '—'], ['Avg time to kill', r.avgTimeToKill ? Math.round(r.avgTimeToKill) + ' ms' : '—'],
    ['Shots hit / fired', `${r.hits} / ${r.shots}`],
  ];
  if (r.onTarget !== null) items.push(['Time on target', r.onTarget.toFixed(1) + '%']);
  return <div className="stats">{items.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>;
}

export function ScoreChart({ results }: { results: SessionResult[] }) {
  if (results.length < 2) return <p className="hint">Play two or more runs of this mode to see your score trend.</p>;
  const data = results.slice(-30), W = 640, H = 160, max = Math.max(...data.map(r => r.score), 1);
  const x = (i: number) => 46 + (i / (data.length - 1)) * (W - 56), y = (v: number) => 10 + (1 - v / max) * (H - 30);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Score history">
      {[0, 0.5, 1].map(f => <g key={f}><line x1="46" x2={W - 8} y1={y(max * f)} y2={y(max * f)} /><text x="40" y={y(max * f) + 3} textAnchor="end">{Math.round(max * f)}</text></g>)}
      <polyline points={data.map((r, i) => `${x(i)},${y(r.score)}`).join(' ')} />
      {data.map((r, i) => <circle key={r.date} cx={x(i)} cy={y(r.score)} r="3.5"><title>{`${new Date(r.date).toLocaleString()}: ${r.score}`}</title></circle>)}
      <text x={46} y={H - 4}>older</text><text x={W - 8} y={H - 4} textAnchor="end">latest</text>
    </svg>
  );
}

export function HistoryPanel() {
  const history = useGame(s => s.history);
  const [mode, setMode] = useState<ModeId>(history[history.length - 1]?.mode ?? 'gridshot');
  const rows = history.filter(r => r.mode === mode);
  const best = rows.reduce((b, r) => Math.max(b, r.score), 0);
  return (
    <section className="card wide">
      <div className="seg">{MODE_IDS.map(m => <button key={m} className={m === mode ? 'on' : ''} onClick={() => setMode(m)}>{MODES[m].name}</button>)}</div>
      <p className="hint">{rows.length} {rows.length === 1 ? 'run' : 'runs'} · best score {best.toLocaleString()}</p>
      <ScoreChart results={rows} />
      <table>
        <thead><tr><th>Date</th><th>Length</th><th>Score</th><th>Accuracy</th><th>TPM</th><th>Reaction</th><th>TTK</th></tr></thead>
        <tbody>{rows.slice(-10).reverse().map(r => <tr key={r.date}><td>{new Date(r.date).toLocaleString()}</td><td>{Math.round(r.duration)}s</td><td>{r.score}</td><td>{r.accuracy.toFixed(1)}%</td><td>{r.targetsPerMinute.toFixed(0)}</td><td>{Math.round(r.avgReaction)} ms</td><td>{Math.round(r.avgTimeToKill)} ms</td></tr>)}</tbody>
      </table>
      {history.length > 0 && <button className="ghost" onClick={() => { if (confirm('Delete all score history?')) clearHistory(); }}>Clear history</button>}
    </section>
  );
}

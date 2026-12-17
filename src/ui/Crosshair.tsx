import React from 'react';
import type { Crosshair as Config } from '../stores/settings';

export function Crosshair({ c, spread = 0 }: { c: Config; spread?: number }) {
  const gap = c.gap + (c.dynamic ? spread : 0), t = c.thickness, L = c.length, mid = 60;
  const bars = [
    [mid - t / 2, mid - gap - L, t, L], [mid - t / 2, mid + gap, t, L],
    [mid - gap - L, mid - t / 2, L, t], [mid + gap, mid - t / 2, L, t],
  ];
  if (c.dot) bars.push([mid - t / 2, mid - t / 2, t, t]);
  const o = c.outline;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" style={{ opacity: c.opacity, overflow: 'visible' }} shapeRendering="crispEdges">
      {o > 0 && L + t > 0 && bars.filter(b => b[2] > 0 && b[3] > 0).map((b, i) => <rect key={'o' + i} x={b[0] - o} y={b[1] - o} width={b[2] + o * 2} height={b[3] + o * 2} fill="#000" />)}
      {bars.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} fill={c.color} />)}
    </svg>
  );
}

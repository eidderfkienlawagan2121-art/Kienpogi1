import React from 'react';

export function Slider(p: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="row">
      <span>{p.label}</span>
      <input type="range" min={p.min} max={p.max} step={p.step} value={p.value} onChange={e => p.onChange(Number(e.target.value))} />
      <b>{p.format ? p.format(p.value) : p.value}</b>
    </label>
  );
}
export function Toggle(p: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row">
      <span>{p.label}</span>
      <input type="checkbox" checked={p.value} onChange={e => p.onChange(e.target.checked)} />
    </label>
  );
}
export function Choice<T extends string | number>(p: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="row">
      <span>{p.label}</span>
      <div className="seg">
        {p.options.map(([v, name]) => (
          <button key={String(v)} className={v === p.value ? 'on' : ''} onClick={() => p.onChange(v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

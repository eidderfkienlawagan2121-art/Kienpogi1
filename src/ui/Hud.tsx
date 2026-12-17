import React from 'react';
import { useGame } from '../stores/game';
import { useSettings } from '../stores/settings';
import { WEAPONS } from '../game/weapons/config';
import { MODES } from '../game/training/modes';
import { Crosshair } from './Crosshair';

const clock = (t: number) => `${Math.floor(Math.ceil(t) / 60)}:${String(Math.ceil(t) % 60).padStart(2, '0')}`;

export function Hud() {
  const hud = useGame(s => s.hud), mode = useGame(s => s.mode), marker = useGame(s => s.marker);
  const crosshair = useSettings(s => s.crosshair), slots = useSettings(s => s.slots), showFps = useSettings(s => s.showFps);
  return (
    <div className="hud">
      {hud.scoped && <div className="scope"><i className="h" /><i className="v" /><i className="d" /></div>}
      <div className="center">{!hud.hideCrosshair && !hud.scoped && <Crosshair c={crosshair} spread={hud.spreadPx} />}</div>
      {marker.id > 0 && <div key={marker.id} className={'center marker' + (marker.kill ? ' kill' : '')}><i /><i /><i /><i /></div>}
      <div className="top">
        <div><small>SCORE</small><b data-testid="score">{hud.score.toLocaleString()}</b></div>
        <div className="timer"><small>{MODES[mode].name.toUpperCase()}</small><b data-testid="timer">{clock(hud.time)}</b></div>
        <div><small>ACCURACY</small><b data-testid="accuracy">{hud.shots ? hud.accuracy.toFixed(1) : '—'}%</b></div>
        <div><small>TARGETS</small><b data-testid="kills">{hud.kills}</b></div>
      </div>
      <div className="bottomRight">
        <div className="ammo">{WEAPONS[hud.weapon].infinite ? <b data-testid="ammo">∞</b> : <><b data-testid="ammo">{hud.ammo}</b><span>/ {hud.magazine}</span></>}</div>
        <div className="weaponName">{WEAPONS[hud.weapon].name}<small>{WEAPONS[hud.weapon].category}</small></div>
        <div className="slots">{slots.map((id, i) => <span key={i} className={i === hud.slot ? 'on' : ''}>{i + 1} {WEAPONS[id].name}</span>)}</div>
        {hud.state === 'reload' && <div className="reload"><i style={{ width: `${Math.min(100, hud.reload * 100)}%` }} /></div>}
      </div>
      <div className="bottomLeft">
        <div>{hud.stance.toUpperCase()} · {hud.speed.toFixed(1)} m/s{showFps ? ` · ${hud.fps} FPS` : ''}</div>
        <small>R reload · F inspect · 1-3 weapons · B weapon menu · Ctrl/C crouch &amp; slide · Esc pause</small>
      </div>
      {hud.countdown > 0 && <div className="countdown" key={hud.countdown}>{hud.countdown}</div>}
    </div>
  );
}

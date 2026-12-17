import React, { useEffect } from 'react';
import { useSettings } from '../stores/settings';
import { WEAPONS, WEAPON_IDS, WeaponId } from '../game/weapons/config';
import type { Game } from '../game/core/Game';

/** Pop-up opened with B while playing. Pick a gun to put it in your current slot. Keys 1-9 also pick. */
export function WeaponMenu({ game, current }: { game: Game; current: WeaponId }) {
  const slots = useSettings(s => s.slots);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'KeyB') { e.preventDefault(); game.closeWeaponMenu(true); }
      else if (e.code === 'Escape') game.closeWeaponMenu(false);
      else if (/^Digit[1-9]$/.test(e.code)) {
        const id = WEAPON_IDS[Number(e.code.slice(5)) - 1];
        if (id) game.chooseWeapon(id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);
  return (
    <div className="overlay">
      <h2>CHOOSE WEAPON</h2>
      <div className="wgrid">
        {WEAPON_IDS.map((id, i) => {
          const w = WEAPONS[id], slot = slots.indexOf(id);
          return (
            <button key={id} data-testid={'pick-' + id} className={'wcard' + (id === current ? ' on' : '') + (id === 'headhunter' ? ' hh' : '')} onClick={() => game.chooseWeapon(id)}>
              <span className="wkey">{i + 1}</span>
              <b>{w.name}</b>
              <small>{w.category}</small>
              <div className="wstats">
                <span>{w.fireRate} RPM</span>
                <span>{w.infinite ? '∞ ammo' : w.magazine + ' rds'}</span>
                <span>{w.auto ? 'Auto' : 'Semi'}</span>
              </div>
              {id === current ? <em>EQUIPPED</em> : slot >= 0 ? <em>Slot {slot + 1}</em> : null}
            </button>
          );
        })}
      </div>
      <p className="hint">Click or press 1-9 to equip · B to close</p>
    </div>
  );
}

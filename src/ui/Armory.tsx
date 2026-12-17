import React, { useEffect, useState } from 'react';
import { Slider, Choice } from '../components/controls';
import { useSettings } from '../stores/settings';
import { useGame } from '../stores/game';
import { ModelId, SightId, SkinId, SKINS, WeaponId, WEAPONS, WEAPON_IDS, Loadout } from '../game/weapons/config';
import type { Game } from '../game/core/Game';

const SIGHTS: Record<SightId, string> = { iron: 'Iron', reddot: 'Red dot', holo: 'Holo', scope: 'Scope', frame: 'Frame' };

export function Armory({ game }: { game: Game }) {
  const slots = useSettings(s => s.slots), loadouts = useSettings(s => s.loadouts), offset = useSettings(s => s.offset);
  const [id, setId] = useState<WeaponId>(slots[0]);
  const [flip, setFlip] = useState(false);
  const [note, setNote] = useState('');
  const cfg = WEAPONS[id], l = loadouts[id];
  useEffect(() => { useGame.setState({ previewWeapon: id }); return () => useGame.setState({ previewWeapon: null }); }, [id]);
  const up = (patch: Partial<Loadout>) => useSettings.setState({ loadouts: { ...loadouts, [id]: { ...l, ...patch } } });
  const assign = (slot: number) => {
    const next = [...slots];
    const from = next.indexOf(id);
    if (from >= 0) next[from] = next[slot]; // swap so a weapon is never in two slots
    next[slot] = id;
    useSettings.setState({ slots: next });
  };
  const upload = async (file?: File) => {
    if (!file) return;
    try { await game.loadModel(id, file, flip); setNote(`Loaded ${file.name}. It stays until you reload the page.`); }
    catch (e) { setNote('Could not load model: ' + (e as Error).message); }
  };
  return (
    <div className="armory">
      <section className="card">
        <h3>Weapons</h3>
        {WEAPON_IDS.map(w => (
          <button key={w} className={'weapon' + (w === id ? ' on' : '')} onClick={() => { setId(w); setNote(''); }}>
            <b>{WEAPONS[w].name}</b><small>{WEAPONS[w].category}{slots.includes(w) ? ` · key ${slots.indexOf(w) + 1}` : ''}</small>
          </button>
        ))}
        <div className="row"><span>Assign to key</span><div className="seg">{[0, 1, 2].map(i => <button key={i} className={slots[i] === id ? 'on' : ''} onClick={() => assign(i)}>{i + 1}</button>)}</div></div>
        <dl>
          <dt>Fire rate</dt><dd>{cfg.fireRate} RPM</dd><dt>Magazine</dt><dd>{cfg.infinite ? '∞ unlimited' : cfg.magazine}</dd>
          <dt>Reload</dt><dd>{cfg.infinite ? 'none' : cfg.reload + 's'}</dd><dt>ADS FOV</dt><dd>{cfg.adsFov}°</dd>
          <dt>Spread</dt><dd>{cfg.spread}° / {cfg.adsSpread}° ADS</dd><dt>Mode</dt><dd>{cfg.auto ? 'Automatic' : 'Semi-auto'}</dd>
        </dl>
      </section>
      <div className="stage" />
      <section className="card">
        <h3>Customize</h3>
        <Choice<SightId> label="Sight" value={l.sight} options={cfg.sights.map(s => [s, SIGHTS[s]])} onChange={sight => up({ sight })} />
        <Choice<ModelId> label="Body" value={l.model} options={[['compact', 'Compact'], ['standard', 'Standard'], ['heavy', 'Heavy']]} onChange={model => up({ model })} />
        <div className="row"><span>Skin</span><div className="swatches">
          {(Object.keys(SKINS) as SkinId[]).map(k => <button key={k} title={SKINS[k].name} aria-label={SKINS[k].name} className={k === l.skin ? 'on' : ''}
            style={{ background: '#' + SKINS[k].main.toString(16).padStart(6, '0') }} onClick={() => up({ skin: k })} />)}
        </div></div>
        <h3>Weapon position</h3>
        {(['x', 'y', 'z'] as const).map((a, i) => <Slider key={a} label={['Left / right', 'Down / up', 'Near / far'][i]} value={offset[a]} min={-0.08} max={0.08} step={0.005}
          format={v => (v * 100).toFixed(1)} onChange={v => useSettings.setState({ offset: { ...offset, [a]: v } })} />)}
        <h3>Custom 3D model</h3>
        <p className="hint">Load a .glb to replace this weapon's gun meshes. Parts named “mag”, “slide” or “bolt” animate. Textures are not imported.</p>
        <label className="row"><span>Flip front/back</span><input type="checkbox" checked={flip} onChange={e => setFlip(e.target.checked)} /></label>
        <input type="file" accept=".glb" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
        <button className="ghost" onClick={() => { game.resetModel(id); setNote('Using the built-in model.'); }}>Use built-in model</button>
        {note && <p className="hint">{note}</p>}
      </section>
    </div>
  );
}

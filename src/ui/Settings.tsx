import React from 'react';
import { Slider, Toggle, Choice } from '../components/controls';
import { defaults, useSettings, Settings, Crosshair as Config } from '../stores/settings';
import { Crosshair } from './Crosshair';

const set = (patch: Partial<Settings>) => useSettings.setState(patch);
const pct = (v: number) => Math.round(v * 100) + '%';

export function SettingsPanel() {
  const s = useSettings(x => x);
  return (
    <div className="columns">
      <section className="card">
        <h3>Sensitivity &amp; view</h3>
        <Slider label="Mouse sensitivity" value={s.sensitivity} min={0.1} max={5} step={0.05} format={v => v.toFixed(2)} onChange={sensitivity => set({ sensitivity })} />
        <Slider label="ADS multiplier" value={s.adsMultiplier} min={0.3} max={2} step={0.05} format={v => v.toFixed(2)} onChange={adsMultiplier => set({ adsMultiplier })} />
        <Slider label="Field of view" value={s.fov} min={70} max={120} step={1} format={v => v + '°'} onChange={fov => set({ fov })} />
        <Toggle label="Head bob" value={s.headBob} onChange={headBob => set({ headBob })} />
        <Toggle label="Toggle aim down sights" value={s.toggleAds} onChange={toggleAds => set({ toggleAds })} />
        <Toggle label="Bunny hop (hold Space)" value={s.bhop} onChange={bhop => set({ bhop })} />
        <Toggle label="No bullet spread" value={s.noSpread} onChange={noSpread => set({ noSpread })} />
      </section>
      <section className="card">
        <h3>Graphics</h3>
        <Choice label="Quality" value={s.quality} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} onChange={quality => set({ quality })} />
        <Toggle label="Show FPS" value={s.showFps} onChange={showFps => set({ showFps })} />
        <Toggle label="Fullscreen on start" value={s.fullscreen} onChange={fullscreen => set({ fullscreen })} />
        <h3>Audio</h3>
        <Slider label="Master volume" value={s.volume} min={0} max={1} step={0.05} format={pct} onChange={volume => set({ volume })} />
        <Slider label="Hit sounds" value={s.hitVolume} min={0} max={1} step={0.05} format={pct} onChange={hitVolume => set({ hitVolume })} />
        <button className="ghost" onClick={() => { const d = defaults(); set({ sensitivity: d.sensitivity, adsMultiplier: d.adsMultiplier, fov: d.fov, quality: d.quality, volume: d.volume, hitVolume: d.hitVolume }); }}>Reset to defaults</button>
      </section>
    </div>
  );
}

export function CrosshairPanel() {
  const c = useSettings(s => s.crosshair);
  const up = (patch: Partial<Config>) => set({ crosshair: { ...c, ...patch } });
  return (
    <div className="columns">
      <section className="card">
        <h3>Crosshair</h3>
        <label className="row"><span>Color</span><input type="color" value={c.color} onChange={e => up({ color: e.target.value })} /></label>
        <Slider label="Size" value={c.length} min={0} max={24} step={1} onChange={length => up({ length })} />
        <Slider label="Thickness" value={c.thickness} min={1} max={8} step={1} onChange={thickness => up({ thickness })} />
        <Slider label="Gap" value={c.gap} min={0} max={20} step={1} onChange={gap => up({ gap })} />
        <Slider label="Outline" value={c.outline} min={0} max={3} step={1} onChange={outline => up({ outline })} />
        <Slider label="Opacity" value={c.opacity} min={0.2} max={1} step={0.05} format={pct} onChange={opacity => up({ opacity })} />
        <Toggle label="Center dot" value={c.dot} onChange={dot => up({ dot })} />
        <Choice label="Behaviour" value={c.dynamic ? 'd' : 's'} options={[['s', 'Static'], ['d', 'Dynamic']]} onChange={v => up({ dynamic: v === 'd' })} />
      </section>
      <section className="card preview">
        <h3>Preview</h3>
        <div className="previewBox"><Crosshair c={c} spread={c.dynamic ? 6 : 0} /></div>
      </section>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Game } from '../game/core/Game';
import { useGame } from '../stores/game';
import { useSettings } from '../stores/settings';
import { MODES, MODE_IDS } from '../game/training/modes';
import { Slider, Choice } from '../components/controls';
import { Hud } from './Hud';
import { SettingsPanel, CrosshairPanel } from './Settings';
import { Armory } from './Armory';
import { WeaponMenu } from './WeaponMenu';
import { HistoryPanel, ResultGrid, ScoreChart } from './Stats';

type Tab = 'train' | 'weapons' | 'crosshair' | 'settings' | 'stats';
const TABS: [Tab, string][] = [['train', 'Training'], ['weapons', 'Weapons'], ['crosshair', 'Crosshair'], ['settings', 'Settings'], ['stats', 'Analytics']];

function TrainPanel({ game }: { game: Game }) {
  const mode = useGame(s => s.mode), history = useGame(s => s.history);
  const duration = useSettings(s => s.duration), size = useSettings(s => s.targetSize), speed = useSettings(s => s.targetSpeed), color = useSettings(s => s.targetColor);
  return (
    <>
      <div className="modes">
        {MODE_IDS.map(id => (
          <button key={id} data-testid={'mode-' + id} className={'mode' + (id === mode ? ' on' : '')} onClick={() => useGame.setState({ mode: id })}>
            <b>{MODES[id].name}</b><span>{MODES[id].description}</span>
            <small>Best: {history.filter(r => r.mode === id).reduce((b, r) => Math.max(b, r.score), 0).toLocaleString()}</small>
          </button>
        ))}
      </div>
      <section className="card launch">
        <div>
          <Choice label="Duration" value={duration} options={[[30, '30s'], [60, '60s'], [120, '120s']]} onChange={v => useSettings.setState({ duration: v })} />
          <Slider label="Target size" value={size} min={0.5} max={1.8} step={0.05} format={v => v.toFixed(2) + '×'} onChange={v => useSettings.setState({ targetSize: v })} />
          <Slider label="Target speed" value={speed} min={0.4} max={2.5} step={0.1} format={v => v.toFixed(1) + '×'} onChange={v => useSettings.setState({ targetSpeed: v })} />
          <label className="row"><span>Target color</span><input type="color" value={color} onChange={e => useSettings.setState({ targetColor: e.target.value })} /></label>
        </div>
        <button className="play" data-testid="play" onClick={() => game.start(mode)}>PLAY {MODES[mode].name.toUpperCase()}</button>
      </section>
    </>
  );
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('train');
  const [pauseSettings, setPauseSettings] = useState(false);
  const weaponMenu = useGame(s => s.weaponMenu), currentWeapon = useGame(s => s.hud.weapon);
  const mouseLocked = useGame(s => s.mouseLocked), lockError = useGame(s => s.lockError);
  const screen = useGame(s => s.screen), result = useGame(s => s.result), history = useGame(s => s.history);

  useEffect(() => {
    let g: Game;
    try { g = new Game(canvas.current!); } catch (e) { setError((e as Error).message); return; }
    setGame(g);
    (window as any).__aim = { game: g, useGame, useSettings };
    return () => g.dispose();
  }, []);
  useEffect(() => { if (screen !== 'paused') setPauseSettings(false); }, [screen]);

  return (
    <>
      <canvas ref={canvas} />
      {error && <div className="overlay"><p>{error}</p></div>}
      {game && screen === 'playing' && <Hud />}
      {game && screen === 'playing' && !mouseLocked && (
        <div className="lockBanner"><b>CLICK ANYWHERE TO CAPTURE MOUSE</b>{lockError && <small>{lockError}</small>}</div>
      )}
      {game && screen === 'menu' && (
        <div className={'menu' + (tab === 'weapons' ? ' clear' : '')}>
          <header>
            <h1>AIM<em>FORGE</em></h1>
            <nav>{TABS.map(([id, name]) => <button key={id} data-testid={'tab-' + id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{name}</button>)}</nav>
          </header>
          <main>
            {tab === 'train' && <TrainPanel game={game} />}
            {tab === 'weapons' && <Armory game={game} />}
            {tab === 'crosshair' && <CrosshairPanel />}
            {tab === 'settings' && <SettingsPanel />}
            {tab === 'stats' && <HistoryPanel />}
          </main>
          <footer>WASD move · Shift sprint · Ctrl/C crouch, slide · Space jump · LMB shoot · RMB aim · R reload · F inspect · 1-3 weapons · B weapon menu · Esc pause</footer>
        </div>
      )}
      {game && screen === 'paused' && weaponMenu && <WeaponMenu game={game} current={currentWeapon} />}
      {game && screen === 'paused' && !weaponMenu && (
        <div className="overlay">
          <h2>PAUSED</h2>
          {pauseSettings ? <><SettingsPanel /><CrosshairPanel /></> : null}
          <div className="buttons">
            <button className="play" data-testid="resume" onClick={() => game.resume()}>Resume</button>
            <button onClick={() => setPauseSettings(v => !v)}>{pauseSettings ? 'Hide settings' : 'Settings'}</button>
            <button onClick={() => game.start(useGame.getState().mode)}>Restart</button>
            <button data-testid="quit" onClick={() => game.quit()}>Main menu</button>
          </div>
        </div>
      )}
      {game && screen === 'results' && result && (
        <div className="overlay">
          <h2>{MODES[result.mode].name.toUpperCase()} — RESULTS</h2>
          <section className="card wide">
            <ResultGrid r={result} />
            <ScoreChart results={history.filter(r => r.mode === result.mode)} />
          </section>
          <div className="buttons">
            <button className="play" onClick={() => game.start(result.mode)}>Play again</button>
            <button data-testid="menu" onClick={() => game.quit()}>Main menu</button>
          </div>
        </div>
      )}
    </>
  );
}

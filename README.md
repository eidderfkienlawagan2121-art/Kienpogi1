# AimForge — 3D FPS Aim Trainer

## Laruin agad (walang install)
I-double-click ang `dist/AimForge.html` at buksan sa **Chrome o Edge** sa desktop.

## Development
```bash
npm install
npm run dev          # Vite dev server
npm run build        # type check + production build
npm run standalone   # isang self-contained na dist/AimForge.html
```
Paalala: ang `standalone` bundle ang na-test. Ang `npm install`, `dev` at `build` (Vite) ay **hindi pa na-test**.

## Controls
| Key | Aksyon |
|---|---|
| W A S D | Galaw |
| Shift | Sprint |
| Ctrl o C | Crouch; pindutin habang sprinting para mag-slide |
| Space | Jump (air strafe; bunny hop sa Settings) |
| Mouse 1 / Mouse 2 | Baril / ADS |
| R / F | Reload / Inspect |
| 1 2 3 o scroll | Palit ng baril |
| Esc | Pause |

**Ctrl+W** ay nagsasara ng browser tab. Gamitin ang **C** para sa crouch, o iwanang naka-on ang "Fullscreen on start".

## Metrics
- **Accuracy**: tama ÷ putok
- **Hit percentage**: target na napatumba ÷ target na lumabas
- **Reaction time**: mula sa paglabas ng bagong target (o huling kill) hanggang sa unang putok
- **Time to kill**: mula sa pagiging available ng target hanggang mapatumba
- **Targets per minute**, **time on target** (Tracking), at score history sa Analytics tab

## Mga kaibahan sa orihinal na spec
| Spec | Ginamit | Dahilan |
|---|---|---|
| Three.js | Sariling WebGL2 renderer (`game/core/Renderer.ts`) | Hindi available ang package noong ginawa |
| Rapier.js | AABB collision + raycasts (`game/physics`) | Pareho |
| Zustand | `stores/createStore.ts` (parehong API style) | Pareho |
| GLB weapons at hands | Procedural na placeholder models | Walang 3D assets |

## Pagpapalit ng models
- **Sa laro:** Weapons tab → Custom 3D model → pumili ng `.glb`. Mga mesh ng baril lang ang pinapalitan. Ang parts na may "mag", "slide" o "bolt" sa pangalan ay gumagalaw. Walang textures, skeletal animation, o compressed meshes, at hindi nase-save pag-reload. Ang ADS line ay galing pa rin sa built-in na sight.
- **Sa code:** palitan ang `buildWeapon()` sa `game/weapons/models.ts`. Kahit anong nagbabalik ng `WeaponParts` ay gagana sa animations.

## Structure
```
src/
  components/   reusable UI controls
  game/
    core/         loop, renderer, geometry, input, GLB import
    player/       movement, slide, air control
    camera/       look, recoil, head bob
    weapons/      config (dito mag-tune), logic, models, animation
    targets/      pooled targets
    training/     modes, session scoring, analytics
    physics/      collision at raycasts
    audio/        synthesized Web Audio
    effects/      decals, sparks, shards, casings, tracers
    environments/ training hall
  stores/       settings at game state (localStorage)
  ui/           menus, HUD, crosshair, results
  styles/
```

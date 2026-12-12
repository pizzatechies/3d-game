# Gridhaven

A small 3D city-building game that runs in the browser. Lay roads, zone homes, shops and industry, keep the power on, and watch a low-poly town grow into a skyline. It has traffic, smoking chimneys and spinning wind turbines.

Built with [three.js](https://threejs.org/). All models are made in code, so the game needs no art files.

## Play

```bash
npm install
npm run dev
```

Then open http://localhost:8000.

To make a single self-contained file, run:

```bash
npm run build
```

`dist/index.html` then works from any web host, or opened straight from disk.

## How it plays

- **Roads** carry traffic and power. Roads can cross water as bridges.
- **Zones** grow buildings by themselves when three things are true: there is a road within 3 tiles, the zone is powered, and there is demand.
  - Homes (R) need jobs nearby. Shops (C) need residents. Industry (I) needs workers.
  - The R/C/I bars in the top bar show demand.
- **Power** flows from plants through roads, zones and buildings. A coal plant is cheap and strong but pollutes. Wind is clean but weak. If demand is higher than supply, the buildings furthest from a plant go dark.
- **Land value** rises near water, trees, parks and schools, and falls near pollution. High value plus a large population lets buildings grow to level 2 and 3 (apartments and towers, offices and skyscrapers).
- **Money:** taxes come in every month, and roads and services cost upkeep. 9% tax is neutral. Going higher earns more but slows growth.
- **Map views** (V) tint the map to show the power grid, pollution or land value.
- The city saves itself in the browser every game year. You can also save from the city menu (click the city name).

## Controls

| Action | Mouse / keyboard | Touch |
| --- | --- | --- |
| Pick a tool | `1`–`0` or the toolbar | Tap the toolbar |
| Build | Click or drag | Drag with one finger |
| Move the camera | `WASD`, arrow keys, middle-drag, or drag with Inspect | Two-finger drag |
| Rotate | Right-drag or `Q` / `E` | Two-finger twist |
| Zoom | Scroll or `R` / `F` | Pinch |
| Pause | `P` | Pause button |
| Undo | `Ctrl`+`Z` | Undo button |
| Cancel / close | `Esc` | |

## Code map

| File | What it does |
| --- | --- |
| `src/config.js` | Map size, costs, building stats, tool list |
| `src/world.js` | Tile data, terrain generation, edit plans, undo, save/load |
| `src/sim.js` | Road access, power grid, pollution, land value, demand, growth, budget |
| `src/starter.js` | Builds the starter town and lets it grow for a while |
| `src/render/models.js` | Procedural low-poly buildings, trees, cars |
| `src/render/view.js` | Keeps the 3D scene in step with the world |
| `src/render/traffic.js`, `smoke.js` | Cars and chimney smoke |
| `src/controls.js`, `input.js`, `tools.js` | Camera, pointer/keyboard handling, build tools |
| `src/ui.js`, `style.css` | HUD and panels |

`npm run check` runs the simulation for a few game years with no browser, and prints population, money and demand. Use it to check balance changes.

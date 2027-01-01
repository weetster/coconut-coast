# CLAUDE.md

Guidance for working on Coconut Coast, a cozy late-90s style 3D jet-ski game.

## Project shape

- **Everything lives in `index.html`**: CSS, HUD/title markup, and one `<script type="module">`. There's no build step, no package.json and no assets.
- Three.js is pinned to **`three@0.160.0`** through the import map (`three` and `three/addons/`). If you upgrade, check `colorspace`, lighting-intensity and `mergeGeometries` behavior.
- Fonts come from Google Fonts: Bungee for display text, Fredoka for body text.
- The script is split into sections with banner comments (`/* ===== Section ===== */`): Helpers → World shape → Renderer/scene → Sky → Terrain → Water → Particles → Static props → Race course → Island decorations → Dynamic props → Player → Time of day → Audio → Input → Game state/HUD/minimap → Simulation → World animation → Player visuals → Camera → Main loop. Keep new code in the matching section.
- **Deployment:** GitHub Pages serves the root of `main` at https://weetster.github.io/coconut-coast/. **Pushing to `main` deploys**, so don't push broken builds.
- Keep it an **original** game. Don't add names, characters, music, levels or a look copied from real games (Wave Race, Diddy Kong Racing, Sonic, etc.). Matching the general vibe is fine.

## Invariants and gotchas

- **Waves are defined twice and must match.** `waveH()` in JS is used for physics, buoys, particles and the camera. `WAVE_GLSL` is used by the water vertex shader. If you change one, change the other identically, or the ski will float above or sink below the visible water.
- **`terrainH(x,z)` is the single source of truth for land.** It drives the terrain mesh, the 1024² heightmap `DataTexture` (`hmTex`, covering ±1000 world units at about 2 units per pixel, encoded as `(h+14)/24` in the red channel and decoded the same way in the water shader for shallows and foam), the minimap, prop placement and collisions. Water level is y=0. The beach is roughly h∈[0, 2.4]. It looks up nearby islands in `islandGrid`, so its cost doesn't grow with the number of islands; an island must stay inside ±1000 and nothing may reach past `reach()`. The terrain mesh only has triangles where something rises above the deep seabed (one flat quad covers the rest).
- **Home and the outer regions:** `HOME` is the original six islands, and the seeded decoration code only picks from those. Everything further out is in `REGIONS` (`land`, plus `shoals` that always stay under water), which is appended to `ISLANDS` and decorated *last*, one mesh per region so it can be culled. Add outer land there, and add props in that loop or after it, so the home layout doesn't shift. Keep channels wide enough for the ski: flood-fill the water to check nothing is cut off. Clouds and mountains follow the camera at half speed so they never get close.
- **Minimap:** `mapBg` covers the whole world and `toMap` converts to map pixels. The view is fixed on the middle until the player is `MAP_HOLD` out, then scrolls to keep them in view. Off-map gate markers sit on the rim.
- **The world is seeded and order-dependent.** `rng` (mulberry32) is consumed in sequence by the island decoration code, *including* `Builder.add`'s per-triangle color jitter. Adding or removing rng calls anywhere earlier shifts every later palm, rock, star and sailboat. That's fine, but re-check that nothing lands on the course or in a gate (`distToCourse`, `isFree`, `reserved`, `obstacles`).
- **Color management is off.** `THREE.ColorManagement.enabled = false` and the output is `LinearSRGBColorSpace`, so hex colors render exactly as written. Custom `ShaderMaterial`s write `gl_FragColor` directly and don't need colorspace includes.
- **Light intensities use r160 physical units**, which divide by π. That's why sun and hemisphere values are around 2. Tune them in the `TODS` presets, not on the lights directly.
- **Heading convention:** forward = `(sin h, cos h)` in XZ, and steering right *decreases* `h`. Objects use Euler order `'YXZ'`, with `rotation.y = atan2(dx, dz)` to face a direction. In model space the jet ski faces +Z.
- **Time-of-day presets (`TODS`):** `todSnapshot()` treats every numeric field as a hex color *except* the ones listed there (`sunI`, `hemiI`, `night`, `near`, `far`). Add any new scalar field to that list. `applyTOD()` pushes `cur` into every uniform and material each frame. Night-dependent effects key off `cur.night` (0 at noon, 0.2 at golden hour, 1 at night): the lighthouse beam, and the star glow (`haloMat` halo sprites and `starReflMat` water reflections, at strength `sqrt(night)`).
- **Static props are merged.** Use `P_B` (lit, with `propMat`) or `G_B` (unlit glow, with `glowMat`), both `Builder`s. They're merged into a single mesh after all decoration code runs (`props` / `glows`), so add static props *before* that "finalize static meshes" point. Color functions passed to `Builder.add` get the triangle centroid in **local** geometry space, before the matrix is applied.
- **Palm frond sway** comes from a per-vertex `sway` attribute (0 to 1), animated in `propMat.onBeforeCompile`. Moving objects should use `dynMat` (no sway hook) and be updated each frame in `updateWorld()`.
- **Collisions:** `obstacles` holds `{x, z, r, top}` circles (buoys, posts, rocks, arches, boats, lighthouse). `ramps` holds `{x, z, dx, dz, L, W, H}` wedges (see `rampLocal`). `landObs` holds `{x, z, r}` circles that only walkers hit; the prop helpers (`palm`, `hut`, `rock`…) add them, so new land props should too. The world is clamped at `WORLD_R` (940).
- **Air steering:** `P.spin` is the rotation since takeoff, added to `P.h` in `land()`. Taps turn at `AIR_TURN` and holding one direction (`P.spinHold`) eases up to `AIR_SPIN`. Landing with less than `ALIGN_MAX` of rotation is a clean landing, not a failed spin. A turbo ramp jump only just fits a 720°, so check that it's still landable if you change these rates.
- **On foot:** `P.foot` switches `physics()` to `walk()`. Riding *into* land (`terrainH > -0.5`) calls `goAshore()`; being in water with `terrainH < -0.6` calls `goRide()`. `P.rideT` is a short cooldown that stops the two flickering along the shoreline, and while it runs (or when drifting away from shore) land just nudges the ski back. Feet follow `walkFloor`, which is the pier and its plank ramp or `groundH`, the height of the *drawn* terrain mesh (`terrainH` is smoother and would leave feet floating). `walker` is a separate standing model from the seated `rider`.
- **Race flow:** gates are checked by the sign of `(P - gate)·dir` flipping from negative to positive within `RING_R`. Only the next gate is tested (gate 0 when no race is active). `passGate` handles laps, finishing and the best time. `checkCourse` cancels the race after `OFF_TIME` seconds beyond `OFF_DIST` of the racing line (`distToCourse`); coming back within `BACK_DIST` resets the countdown. Being on foot counts as off the course.
- **Beach-ball goals (easter egg):** each ball keeps its own per-gate `sides` and scores in `ballGoal` when it crosses *any* ring in either direction. Balls stay where they are after scoring, and a ball can't score through the same ring twice in a row (`lastGate`), so it can't be farmed by nudging it back and forth. The goal counter HUD stays hidden until the first goal. At 3 goals the giant rubber `duck` rises near the pier end and fireworks go off. The unlock is saved as the `duck` secret; reset progress to see the reveal again. One extra ball floats just ahead of the start ring. It's placed without using `rng`, so the world layout doesn't shift.
- **Save data:** one JSON object in `localStorage` under `coconutcoast.save`: `{v, best, score, goals, stars:[ids], secrets:[names], settings:{cam, res, music, muted}}`. `SAVED` is the cleaned-up copy read at boot; initialize state from it. `saveText()` builds the save from live state, and the main loop writes it once a second if it changed (also on `pagehide`), so gameplay code never needs to save. To add a field, add it to both. Bump `SAVE_V` only if old data needs converting. The older `coconutcoast.best` / `coconutcoast.duck` keys are still read as a fallback. Every `localStorage` access must be in try/catch. `resetProgress()` removes all the keys and reloads.
- **Star IDs are permanent,** because saves refer to them: `r<ramp>.<k>` over the ramps, `c<gate>` along the course, `s<n>` for the scattered ones, whose positions are a fixed table rather than `rng`. Never renumber or reuse an ID. If the world changes, check that the scattered stars are still over water and clear of `obstacles`.
- **Rendering resolution** is intentionally low (`RES` modes). The canvas is CSS-scaled, with `image-rendering: pixelated` in the chunky modes. Particle size scales with `pMat.uniforms.uScale`.
- **Audio** is created at boot (`initAudio`), so the cozy tune plays on the title screen. Most browsers keep it suspended until the player interacts. While it's suspended, the title shows `#soundBtn` ("TAP FOR MUSIC"), which resumes audio without starting the game; any key press or the game-start click also resumes it. To test the autoplay-allowed path in headless Chrome, add `--autoplay-policy=no-user-gesture-required`. Music is a lookahead step sequencer (`scheduler`) that plays one of the `SONGS`: `cozy` (`playCozy`, 100 BPM, C major) during free ride, and `race` (`playRace`, 132 BPM, D major, with an extra layer on the final lap) while `race.active`. `updateAudio` calls `requestSong()` every frame. Switches land on the next beat, and going back to cozy waits 1.4 s so the finish fanfare can play. Each tune is a `play(step, bar, cycle, time, enter)` function over 16 steps × 4 bars; `enter` is true on the first step after a switch, for an intro hit. Sound effects live in the `sfx` object.

## Testing

There's no test suite. Verify changes by running the game.

1. Serve it: `python3 -m http.server 8765` from the repo root.
2. For a real look, open it in a browser. For automated checks, use headless Chrome with software WebGL. Playwright's bundled Chromium isn't installed here, so point `playwright-core` at the system Chrome:

   ```js
   import { chromium } from 'playwright-core';
   const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome',
     args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
   ```

   Install `playwright-core` in a scratch directory, not in this repo. Listen for `pageerror` and console errors. A favicon 404 is expected.
3. `window.__game` exposes `{P, input, ramps, race, gates, stars, balls, duck, goals, startGame, setTOD, state}` for scripted checks. `startGame()` skips the title screen. Driving works by dispatching `KeyboardEvent`s with `code` (e.g. `KeyW`) on `window`. An autopilot that steers toward `gates[race.next]` is a good way to exercise the course, ramps and tricks.
4. Take screenshots at each time of day (`setTOD(0|1|2)`) after any visual change. Swiftshader runs slowly, and `dt` is capped at 0.05, so game time moves slower than wall time.

## Style

- Dense, compact JS is the house style (short helper names like `M`, `cyl`, `box`, `ico`, `mul`). Match it rather than reformatting the file.
- Favor procedural, low-poly, flat-shaded, vertex-colored geometry over textures or downloaded assets. Canvas textures (like the START banner) use `NearestFilter`.
- Keep the vibe cozy: there are no fail states, and mistakes only cost a little speed.

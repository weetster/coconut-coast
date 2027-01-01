# 🥥 Coconut Coast

A cozy little 3D jet-ski game with late-1990s beachfront vibes: low-poly islands, chunky pixels, turquoise shallows, swaying palms, and a breezy steel-drum soundtrack.

**▶ Play it: https://weetster.github.io/coconut-coast/**

Cruise around a wide, sunny archipelago, race 3 laps through the ring gates, launch off stunt ramps, spin tricks in the air, and hunt down all 40 floating stars. Ride up onto any beach to hop off and explore the islands on foot. There's no way to lose, so you can just ride around and enjoy the sunset.

## Controls

| Key | Action |
| --- | --- |
| **W / ↑** | Throttle |
| **A D / ← →** | Steer (and spin while airborne) |
| **S / ↓** | Brake / reverse |
| **Space** (or Shift) | Turbo |
| **T** | Cycle time of day: Sunny Noon → Golden Hour → Starry Night |
| **C** | Camera: chase / close / sky |
| **P** | Pixel mode: 360p chunky / 240p extra crunchy / full-res smooth |
| **M** | Music on/off |
| **N** | Mute all sound |
| **R** | Back to the start line |
| **H** | Hide/show the help bar |

**Gamepad:** left stick steers, A / right trigger throttles, B / left trigger brakes, X / right bumper turbos.
**Touch:** on-screen steer, turbo and brake buttons; throttle is automatic. On foot you walk automatically too, and the buttons become **RUN** and **STOP**.

## How to play

- **Race:** ride through the green **START** ring to begin a 3-lap race. A bobbing arrow marks the next gate. Changed your mind? Ride well away from the course and the race cancels itself after a short countdown.
- **Tricks:** hit a ramp (or a big wave at speed), then hold left or right in the air to spin. Land a clean 360° or 720° for points and turbo. Miss the landing and you'll splash down. Tapping left or right just turns you a little, so you can line up your landing without losing speed.
- **Turbo:** it refills when you pass through rings, collect stars, or land tricks.
- **Stars:** 40 are scattered around. Some sit along the course, some float over the ramp landings, and the rest are tucked around the islands.
- **Exploring:** the home islands sit in the middle of a big open sea. Ride out in any direction to find more: a maze of islets, a mountain, long sandbars, twin islands and turquoise shallows. The minimap scrolls along with you, and the green dot on its rim points back to the start ring.
- **On foot:** ride onto any beach and you hop off and walk. The same keys move and turn you, and turbo makes you run. Walk into the water anywhere, or off the end of the pier, and the jet ski reappears under you. Going ashore during a race starts the same countdown as leaving the course.
- **Saving:** your stars, points, best time, secrets and settings (camera, pixels, music, sound) are kept in your browser for next time. To start over, use **Reset progress** on the title screen.

## Running locally

It's a single static `index.html` with no build step. Three.js and the fonts load from CDNs, so you need an internet connection. Serve the folder with any static server:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening the file directly (`file://`) usually works too, but a local server avoids browser quirks.

## Testing

A smoke test loads the game in headless Chrome, checks the world and drives a full race. It needs Node and Chrome or Chromium:

```sh
cd test
npm install
npm test
```

## Tech

- [Three.js](https://threejs.org/) r160 via an import map (no bundler)
- Procedurally generated islands, props and textures, with no image or model assets
- Custom GLSL for the water (waves, shallows, shore foam, glints) and the sky (gradient, sun/moon, stars)
- All music and sound effects are synthesized live with the Web Audio API
- Deployed with GitHub Pages from the `main` branch

Coconut Coast is an original game inspired by the general feel of 90s beach-themed racers. It doesn't use any characters, assets, names or levels from existing games.

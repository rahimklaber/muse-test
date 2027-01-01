# Pulse — Step Sequencer PWA

A browser-based drum machine and step sequencer. All sounds are synthesized
live with the Web Audio API — no samples, no network requests, fully offline.
Installable as a PWA on desktop and mobile.

## Features

- **5 synthesized voices**: kick, snare, hi-hat, clap, and a detuned sawtooth
  bass through a filter envelope — all generated with oscillators and noise,
  zero audio files
- **16-step sequencer** with per-track color coding and a live playhead
- **Sample-accurate scheduling** using the Web Audio lookahead scheduler
  pattern, so timing stays tight regardless of UI rendering
- **Tempo (60–180 BPM), swing, and master volume** controls
- **4 presets**: Four Floor, Boom Bap, Trap, Breakbeat
- **Randomize** button with per-track densities tuned to stay musical
- **Pattern persistence** via `localStorage` — your beat survives reloads
- **Keyboard shortcuts**: `Space` play/stop, `1`–`5` trigger voices live
- **Offline-first**: service worker precaches the entire app; installable
  with a custom icon (regular + maskable)

## Run it

Any static file server works:

```sh
python3 -m http.server 8080
# or
npx serve .
```

Then open http://localhost:8080. For the full PWA experience (service worker,
install prompt), serve over HTTPS or localhost.

## Project structure

```
index.html          Markup and transport controls
css/style.css       Dark neon theme, responsive grid
js/audio.js         Web Audio synthesis engine (all voices)
js/app.js           Sequencer state, scheduler, UI, persistence
manifest.json       PWA manifest
sw.js               Service worker (precache + cache-first fetch)
icons/              Generated PNG icons (192/512, any + maskable)
```

## How the sound works

- **Kick**: sine oscillator with an exponential pitch drop (150→45 Hz) and a
  fast gain envelope
- **Snare**: band-passed noise burst plus a short triangle body tone
- **Hi-hat**: high-passed noise, 50 ms decay
- **Clap**: three noise bursts spaced 12 ms apart plus a tail
- **Bass**: two detuned sawtooths through a lowpass filter with an envelope,
  quantized to a minor pentatonic scale so random patterns stay musical

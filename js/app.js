"use strict";

/* Pulse — step sequencer UI and scheduling.
   Uses the classic Web Audio lookahead scheduler: a setInterval runs
   frequently and schedules any steps that fall within a lookahead
   window, so timing stays sample-accurate regardless of UI jank. */

(() => {
  const STEPS = 16;
  const TRACKS = [
    { id: "kick",  name: "Kick" },
    { id: "snare", name: "Snare" },
    { id: "hihat", name: "Hi-Hat" },
    { id: "clap",  name: "Clap" },
    { id: "synth", name: "Bass" },
  ];
  const LOOKAHEAD_MS = 25;
  const SCHEDULE_AHEAD_S = 0.12;

  const PRESETS = {
    "Four Floor": {
      bpm: 124,
      grid: {
        kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
        snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hihat: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
        clap:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        synth: [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
      },
    },
    "Boom Bap": {
      bpm: 90,
      grid: {
        kick:  [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
        snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
        hihat: [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
        clap:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        synth: [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,1,0,0],
      },
    },
    "Trap": {
      bpm: 140,
      grid: {
        kick:  [1,0,0,0, 0,0,0,0, 1,0,0,1, 0,0,0,0],
        snare: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        hihat: [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
        clap:  [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        synth: [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
      },
    },
    "Breakbeat": {
      bpm: 130,
      grid: {
        kick:  [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
        snare: [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
        hihat: [1,0,1,1, 1,0,1,0, 1,1,1,0, 1,0,1,1],
        clap:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
        synth: [1,0,0,0, 0,1,0,0, 0,0,0,1, 0,0,0,0],
      },
    },
  };

  /* ---------- State ---------- */
  const state = {
    playing: false,
    bpm: 120,
    swing: 0,
    grid: {},
    currentStep: -1,
    nextStepTime: 0,
    stepIndex: 0,
    timerId: null,
  };

  TRACKS.forEach((t) => {
    state.grid[t.id] = new Array(STEPS).fill(0);
  });

  /* ---------- DOM refs ---------- */
  const el = {
    sequencer: document.getElementById("sequencer"),
    stepNumbers: document.getElementById("step-numbers"),
    playBtn: document.getElementById("play-btn"),
    bpmSlider: document.getElementById("bpm-slider"),
    bpmValue: document.getElementById("bpm-value"),
    swingSlider: document.getElementById("swing-slider"),
    swingValue: document.getElementById("swing-value"),
    masterVol: document.getElementById("master-vol"),
    masterVolValue: document.getElementById("master-vol-value"),
    clearBtn: document.getElementById("clear-btn"),
    randomBtn: document.getElementById("random-btn"),
    presetButtons: document.getElementById("preset-buttons"),
    installBtn: document.getElementById("install-btn"),
  };

  const cellEls = {};
  const labelEls = {};

  /* ---------- Build grid ---------- */
  function buildGrid() {
    for (let s = 0; s < STEPS; s++) {
      const span = document.createElement("span");
      span.textContent = String(s + 1);
      if (s % 4 === 0) span.classList.add("beat");
      el.stepNumbers.appendChild(span);
    }

    TRACKS.forEach((track) => {
      const row = document.createElement("div");
      row.className = "track";
      row.dataset.track = track.id;
      row.setAttribute("role", "row");

      const label = document.createElement("button");
      label.className = "track-label";
      label.title = `Trigger ${track.name} (key ${TRACKS.indexOf(track) + 1})`;
      label.innerHTML = `<span class="dot"></span>${track.name}`;
      label.addEventListener("pointerdown", () => {
        PulseAudio.trigger(track.id, undefined, 1, Math.floor(Math.random() * 8));
        flashLabel(track.id);
      });
      row.appendChild(label);
      labelEls[track.id] = label;

      cellEls[track.id] = [];
      for (let s = 0; s < STEPS; s++) {
        const cell = document.createElement("button");
        cell.className = "cell";
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-label", `${track.name} step ${s + 1}`);
        cell.setAttribute("aria-pressed", "false");
        if (s % 4 === 0) cell.classList.add("beat-start");
        cell.addEventListener("pointerdown", () => toggleCell(track.id, s));
        row.appendChild(cell);
        cellEls[track.id][s] = cell;
      }
      el.sequencer.appendChild(row);
    });
  }

  function toggleCell(trackId, step) {
    state.grid[trackId][step] = state.grid[trackId][step] ? 0 : 1;
    renderCell(trackId, step);
    if (state.grid[trackId][step]) {
      PulseAudio.trigger(trackId, undefined, 1, step);
    }
  }

  function renderCell(trackId, step) {
    const cell = cellEls[trackId][step];
    const active = !!state.grid[trackId][step];
    cell.classList.toggle("active", active);
    cell.setAttribute("aria-pressed", String(active));
  }

  function renderAll() {
    TRACKS.forEach((t) => {
      for (let s = 0; s < STEPS; s++) renderCell(t.id, s);
    });
  }

  function flashLabel(trackId) {
    const label = labelEls[trackId];
    label.classList.add("triggered");
    setTimeout(() => label.classList.remove("triggered"), 120);
  }

  /* ---------- Playhead ---------- */
  function drawPlayhead(step) {
    if (state.currentStep >= 0) {
      TRACKS.forEach((t) => {
        cellEls[t.id][state.currentStep].classList.remove("playhead");
      });
    }
    state.currentStep = step;
    if (step >= 0) {
      TRACKS.forEach((t) => {
        cellEls[t.id][step].classList.add("playhead");
      });
    }
  }

  /* ---------- Scheduler ---------- */
  function secondsPerStep() {
    return 60 / state.bpm / 4; // 16th notes
  }

  function scheduleStep(step, time) {
    TRACKS.forEach((track, trackIdx) => {
      if (state.grid[track.id][step]) {
        const swingOffset =
          step % 2 === 1 ? (state.swing / 100) * secondsPerStep() * 0.5 : 0;
        PulseAudio.trigger(track.id, time + swingOffset, 1, step + trackIdx * 3);
      }
    });
    const delayMs = Math.max(0, (time - PulseAudio.now()) * 1000);
    setTimeout(() => {
      if (state.playing) drawPlayhead(step);
    }, delayMs);
  }

  function schedulerTick() {
    while (state.nextStepTime < PulseAudio.now() + SCHEDULE_AHEAD_S) {
      scheduleStep(state.stepIndex, state.nextStepTime);
      state.nextStepTime += secondsPerStep();
      state.stepIndex = (state.stepIndex + 1) % STEPS;
    }
  }

  function play() {
    PulseAudio.ensureContext();
    state.playing = true;
    state.stepIndex = 0;
    state.nextStepTime = PulseAudio.now() + 0.06;
    state.timerId = setInterval(schedulerTick, LOOKAHEAD_MS);
    schedulerTick();
    el.playBtn.classList.add("playing");
    el.playBtn.setAttribute("aria-label", "Stop");
    el.playBtn.querySelector(".icon-play").hidden = true;
    el.playBtn.querySelector(".icon-stop").hidden = false;
  }

  function stop() {
    state.playing = false;
    clearInterval(state.timerId);
    state.timerId = null;
    drawPlayhead(-1);
    el.playBtn.classList.remove("playing");
    el.playBtn.setAttribute("aria-label", "Play");
    el.playBtn.querySelector(".icon-play").hidden = false;
    el.playBtn.querySelector(".icon-stop").hidden = true;
  }

  function togglePlay() {
    state.playing ? stop() : play();
  }

  /* ---------- Controls ---------- */
  function bindControls() {
    el.playBtn.addEventListener("click", togglePlay);

    el.bpmSlider.addEventListener("input", () => {
      state.bpm = Number(el.bpmSlider.value);
      el.bpmValue.textContent = String(state.bpm);
    });

    el.swingSlider.addEventListener("input", () => {
      state.swing = Number(el.swingSlider.value);
      el.swingValue.textContent = String(state.swing);
    });

    el.masterVol.addEventListener("input", () => {
      const v = Number(el.masterVol.value);
      el.masterVolValue.textContent = String(v);
      PulseAudio.ensureContext();
      PulseAudio.setVolume(v / 100);
    });

    el.clearBtn.addEventListener("click", () => {
      TRACKS.forEach((t) => state.grid[t.id].fill(0));
      renderAll();
    });

    el.randomBtn.addEventListener("click", () => {
      const density = {
        kick: 0.25, snare: 0.15, hihat: 0.5, clap: 0.1, synth: 0.2,
      };
      TRACKS.forEach((t) => {
        for (let s = 0; s < STEPS; s++) {
          state.grid[t.id][s] = Math.random() < density[t.id] ? 1 : 0;
        }
      });
      if (!state.grid.kick.some(Boolean)) state.grid.kick[0] = 1;
      renderAll();
    });

    Object.entries(PRESETS).forEach(([name, preset]) => {
      const btn = document.createElement("button");
      btn.className = "preset-btn";
      btn.textContent = name;
      btn.addEventListener("click", () => {
        TRACKS.forEach((t) => {
          state.grid[t.id] = [...preset.grid[t.id]];
        });
        state.bpm = preset.bpm;
        el.bpmSlider.value = String(preset.bpm);
        el.bpmValue.textContent = String(preset.bpm);
        renderAll();
      });
      el.presetButtons.appendChild(btn);
    });

    document.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < TRACKS.length) {
        const track = TRACKS[idx];
        PulseAudio.trigger(track.id, undefined, 1, Math.floor(Math.random() * 8));
        flashLabel(track.id);
      }
    });
  }

  /* ---------- Persistence ---------- */
  const STORAGE_KEY = "pulse-state-v1";

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          grid: state.grid,
          bpm: state.bpm,
          swing: state.swing,
          volume: Number(el.masterVol.value),
        })
      );
    } catch { /* storage unavailable — keep playing */ }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      TRACKS.forEach((t) => {
        if (Array.isArray(saved.grid?.[t.id]) && saved.grid[t.id].length === STEPS) {
          state.grid[t.id] = saved.grid[t.id].map((v) => (v ? 1 : 0));
        }
      });
      if (typeof saved.bpm === "number") {
        state.bpm = Math.min(180, Math.max(60, saved.bpm));
        el.bpmSlider.value = String(state.bpm);
        el.bpmValue.textContent = String(state.bpm);
      }
      if (typeof saved.swing === "number") {
        state.swing = Math.min(60, Math.max(0, saved.swing));
        el.swingSlider.value = String(state.swing);
        el.swingValue.textContent = String(state.swing);
      }
      if (typeof saved.volume === "number") {
        el.masterVol.value = String(saved.volume);
        el.masterVolValue.textContent = String(saved.volume);
      }
      return true;
    } catch { /* corrupted save — start fresh */ }
    return false;
  }

  /* ---------- PWA: install prompt + service worker ---------- */
  let deferredInstallPrompt = null;

  function initPWA() {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      el.installBtn.hidden = false;
    });

    el.installBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      el.installBtn.hidden = true;
    });

    window.addEventListener("appinstalled", () => {
      el.installBtn.hidden = true;
    });

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {
          /* offline support unavailable (e.g. file://) — app still works */
        });
      });
    }
  }

  /* ---------- Init ---------- */
  buildGrid();
  bindControls();
  const hadSavedState = loadState();
  renderAll();
  initPWA();
  window.addEventListener("beforeunload", saveState);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveState();
  });

  // Load the first preset so the app makes sound immediately,
  // unless the user already has a saved pattern.
  if (!hadSavedState) {
    el.presetButtons.querySelector(".preset-btn")?.click();
  }
})();

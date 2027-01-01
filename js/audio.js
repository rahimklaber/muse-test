"use strict";

/* Pulse audio engine — all sounds are synthesized with the Web Audio API.
   No samples, no network requests: everything works offline. */

const PulseAudio = (() => {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  function ensureContext() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);

      const length = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    return ctx;
  }

  function setVolume(value) {
    if (master) {
      master.gain.setTargetAtTime(value, ctx.currentTime, 0.01);
    }
  }

  function now() {
    return ctx.currentTime;
  }

  function noiseSource() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    return src;
  }

  /* Kick: sine oscillator with an exponential pitch drop and a fast
     gain envelope. The classic 808-style thump. */
  function kick(time, velocity = 1) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.12);
    gain.gain.setValueAtTime(velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.45);
    osc.connect(gain).connect(master);
    osc.start(time);
    osc.stop(time + 0.5);
  }

  /* Snare: band-passed noise burst plus a short body tone. */
  function snare(time, velocity = 1) {
    const noise = noiseSource();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 1800;
    noiseFilter.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(velocity * 0.7, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
    noise.connect(noiseFilter).connect(noiseGain).connect(master);
    noise.start(time);
    noise.stop(time + 0.25);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, time);
    oscGain.gain.setValueAtTime(velocity * 0.5, time);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    osc.connect(oscGain).connect(master);
    osc.start(time);
    osc.stop(time + 0.12);
  }

  /* Hi-hat: high-passed noise with a very short envelope.
     Open hats (accented steps) get a longer decay. */
  function hihat(time, velocity = 1, open = false) {
    const noise = noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7500;
    const gain = ctx.createGain();
    const decay = open ? 0.35 : 0.05;
    gain.gain.setValueAtTime(velocity * 0.35, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);
    noise.connect(filter).connect(gain).connect(master);
    noise.start(time);
    noise.stop(time + decay + 0.05);
  }

  /* Clap: three quick noise bursts spaced a few ms apart, then a tail. */
  function clap(time, velocity = 1) {
    const noise = noiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1200;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    for (let i = 0; i < 3; i++) {
      const t = time + i * 0.012;
      gain.gain.setValueAtTime(velocity * 0.6, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.011);
    }
    gain.gain.setValueAtTime(velocity * 0.5, time + 0.036);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
    noise.connect(filter).connect(gain).connect(master);
    noise.start(time);
    noise.stop(time + 0.3);
  }

  /* Synth: detuned sawtooth pair through a lowpass filter with an
     envelope. `step` picks a note from a minor pentatonic scale so
     randomized patterns still sound musical. */
  const SYNTH_SCALE = [55, 65.41, 73.42, 82.41, 98, 110, 130.81, 146.83];

  function synth(time, velocity = 1, step = 0) {
    const freq = SYNTH_SCALE[step % SYNTH_SCALE.length];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(200, time);
    filter.frequency.exponentialRampToValueAtTime(2400, time + 0.04);
    filter.frequency.exponentialRampToValueAtTime(300, time + 0.35);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(velocity * 0.28, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);

    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + 0.45);
    }
    filter.connect(gain).connect(master);
  }

  const voices = { kick, snare, hihat, clap, synth };

  function trigger(name, time, velocity = 1, step = 0) {
    ensureContext();
    const t = time ?? now();
    const voice = voices[name];
    if (voice) {
      voice(t, velocity, step);
    }
  }

  return { ensureContext, setVolume, trigger, now };
})();

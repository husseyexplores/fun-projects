/* Piano-like synth with the Web Audio API (no audio files).
 *
 * Each note: a triangle wave plus three quieter sine harmonics (one slightly detuned for
 * warmth), through a low-pass filter that closes as the note fades (bright attack, mellow tail).
 * The envelope is a fast attack, then a natural exponential decay (shorter for high notes),
 * and a short release when the note is let go. Everything goes through a master gain (volume)
 * and a soft clipper (tanh curve: linear for normal levels, rounds off big chords instead of
 * distorting). No DynamicsCompressor: Chrome's adds automatic make-up gain that makes notes
 * swell in over ~300 ms.
 *
 * The AudioContext is created on the first play(), which pages only call from a click or
 * key press, so browsers allow it to start. On iPhone, Web Audio is silenced by the ring/silent
 * switch unless the page's audio session is "playback": unlock() sets that.
 */
(() => {
  'use strict';

  let ctx = null, master = null;
  const active = new Set();
  const freq = (m) => 440 * 2 ** ((m - 69) / 12);
  const gainFor = (v) => (v / 100) ** 1.6 * 1.25;

  function softClip() {
    const ws = ctx.createWaveShaper();
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.abs(x) < 0.6 ? x : Math.sign(x) * (0.6 + 0.4 * Math.tanh((Math.abs(x) - 0.6) / 0.4));
    }
    ws.curve = curve;
    return ws;
  }

  // iPhone/iPad: play through the silent switch.
  let unlocked = false;
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
  }

  function ensure() {
    unlock();
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain();
      master.gain.value = gainFor(window.MTStore ? MTStore.get('volume') : 70);
      const clip = softClip();
      master.connect(clip);
      clip.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }

  const PARTIALS = [[1, 'triangle', 0.62, 0], [2, 'sine', 0.22, 3], [3, 'sine', 0.09, -2], [4, 'sine', 0.04, 0]];

  // one note starting at time t (seconds, context time); held for dur seconds (or until release)
  function voice(m, t, dur, vel) {
    const f = freq(m);
    const out = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.4;
    const bright = Math.min(f * 9, 14000), mellow = Math.min(Math.max(f * 2.5, 500), bright);
    filter.frequency.setValueAtTime(bright, t);
    filter.frequency.setTargetAtTime(mellow, t + 0.02, 0.35);
    // decay time constant: long in the bass, shorter up high
    const tau = Math.max(0.35, Math.min(1.4, 1.4 - (m - 48) * 0.025));
    const g = out.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(vel, t + 0.005);
    g.setTargetAtTime(0, t + 0.005, tau);
    if (dur != null) g.setTargetAtTime(0, t + dur, 0.07); // release
    const end = t + (dur != null ? dur + 0.5 : 8);
    const oscs = PARTIALS.map(([mult, type, amp, cents]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      o.detune.value = cents;
      const a = ctx.createGain();
      a.gain.value = amp;
      o.connect(a).connect(filter);
      o.start(t);
      o.stop(end);
      return o;
    });
    filter.connect(out).connect(master);
    const v = { out, oscs, t };
    active.add(v);
    oscs[0].onended = () => { active.delete(v); out.disconnect(); };
    return v;
  }

  // Play MIDI notes. mode: 'harmonic' (together), 'melodic' (one after another), 'scale' (quicker run).
  function play(notes, opts = {}) {
    if (!ensure()) return 0;
    if (opts.stop !== false) stop();
    const mode = opts.mode || 'melodic';
    const t0 = ctx.currentTime + 0.01;
    const gap = opts.gap || (mode === 'scale' ? 0.3 : 0.62);
    const dur = opts.dur || (mode === 'harmonic' ? 1.6 : mode === 'scale' ? 0.42 : 0.8);
    const vel = (opts.vel ?? 0.7) / Math.sqrt(mode === 'harmonic' ? notes.length : 1);
    notes.forEach((m, i) => {
      const at = mode === 'harmonic' ? t0 + i * (opts.roll || 0) : t0 + i * gap;
      voice(m, at, dur, vel);
    });
    return mode === 'harmonic' ? dur : gap * (notes.length - 1) + dur; // seconds until done
  }

  // Play timed events: [{ ms: [midi, ...], t: seconds from the start, dur: seconds, vel?: 0-1 }]
  // (tunes, rhythms, chord progressions). Stops what was sounding first. `lead` = seconds before
  // the start (room to set up many notes). Returns the start as a performance.now() time in ms,
  // shifted by the output latency, i.e. when time 0 is actually heard; false without Web Audio.
  function sequence(list, { lead = 0.04 } = {}) {
    if (!ensure()) return false;
    stop();
    const perf = performance.now(), t0 = ctx.currentTime + lead;
    for (const e of list) {
      const vel = (e.vel ?? 0.7) / Math.sqrt(Math.max(1, e.ms.length));
      for (const m of e.ms) voice(m, t0 + e.t, e.dur, vel);
    }
    return perf + (lead + (ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * 1000;
  }

  // Start a note and keep it sounding (it still fades like a piano) until release(handle).
  // vel: loudness 0-1 (MIDI keyboards pass how hard the key was hit).
  function hold(m, vel = 0.7) {
    if (!ensure()) return null;
    return voice(m, ctx.currentTime + 0.005, null, vel);
  }

  // Let a held note go, as the pedal setting says (PEDALS):
  //   full  like holding the sustain pedal: the note keeps ringing and fades on its own
  //   half  a gentle fade after letting go; a quick tap still sounds for a moment
  //   off   the note stops when the key is let go, like a piano without pedal
  const PEDALS = {
    full: { min: Infinity, tau: 0, click: 2.5 },
    half: { min: 0.35, tau: 0.35, click: 0.9 },
    off: { min: 0, tau: 0.07, click: 0.4 },
  };
  const pedal = (mode) => PEDALS[mode] || PEDALS.half;
  function release(v, mode = 'half') {
    if (!v || !ctx) return;
    const p = pedal(mode);
    if (p.min === Infinity) return; // full pedal: leave it to ring out (voices end by themselves)
    const now = ctx.currentTime, at = Math.max(now, v.t + p.min);
    const g = v.out.gain;
    g.cancelScheduledValues(at);
    if (at === now) g.setValueAtTime(g.value, now);
    g.setTargetAtTime(0, at, p.tau);
    for (const o of v.oscs) { try { o.stop(at + p.tau * 8); } catch { /* already stopped */ } }
  }
  // how long a click on a key sounds with this pedal setting
  const clickLength = (mode) => pedal(mode).click;

  // Fade out everything that's sounding.
  function stop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const v of active) {
      v.out.gain.cancelScheduledValues(now);
      v.out.gain.setTargetAtTime(0, now, 0.03);
      for (const o of v.oscs) { try { o.stop(now + 0.2); } catch { /* already stopped */ } }
    }
    active.clear();
  }

  function setVolume(v) {
    if (master) master.gain.setTargetAtTime(gainFor(v), ctx.currentTime, 0.02);
  }

  window.MTAudio = { play, sequence, hold, release, clickLength, PEDAL_MODES: Object.keys(PEDALS), stop, setVolume, context: () => ctx };
})();

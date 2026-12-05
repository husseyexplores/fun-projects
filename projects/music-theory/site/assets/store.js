/* Saved settings and practice progress (localStorage, project-prefixed keys).
 *   music-theory-settings  { volume, guitar, levels: { drill: level }, directions: [...], inversions, drill,
 *                            pedal ('full' | 'half' | 'off'), songSpeed, songMode, songMetronome, songGuide }
 *   music-theory-progress  { v: 1, drills: { drill: Theory.newDrill() shape } }
 *   music-theory-learn     { v: 1, lessons: { id: true }, tunes: { id: { plays, best } } }  (best = fewest wrong notes)
 * Every read/write is wrapped: with storage blocked the app still works, it just doesn't remember.
 */
(() => {
  'use strict';

  const SKEY = 'music-theory-settings', PKEY = 'music-theory-progress', LKEY = 'music-theory-learn';
  const DEFAULTS = { volume: 70, guitar: false, levels: {}, directions: ['up'], inversions: false, drill: 'interval-name',
    pedal: 'half', songSpeed: 1, songMode: 'wait', songMetronome: true, songGuide: false, midi: false, songChords: true, songSheet: false,
    keyLayout: 'home', keyLabels: 'keys', songLeft: false,
    keyOctave: 0, transpose: 0, keyRange: 'focus', keyHints: true, markText: 'key' };

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked or full */ }
  }

  const migrate = (x) => {
    if (x && x.keyPiano != null && x.pedal == null) x.pedal = x.keyPiano ? 'off' : 'half';
    if (x) delete x.keyPiano;
    // labels used to be one choice (keys | notes | solfege | off); now letters and names are separate
    if (x && x.keyHints == null && x.keyLabels) {
      x.keyHints = x.keyLabels === 'keys';
      if (x.keyLabels === 'keys') x.keyLabels = 'off';
    }
    return x;
  };
  let settings = { ...DEFAULTS, ...(migrate(read(SKEY)) || {}) };
  let progress = read(PKEY);
  if (!progress || progress.v !== 1 || typeof progress.drills !== 'object') progress = { v: 1, drills: {} };

  const freshLearn = () => ({ v: 1, lessons: {}, tunes: {} });
  const readLearn = () => {
    const l = read(LKEY);
    return l && l.v === 1 && typeof l.lessons === 'object' && typeof l.tunes === 'object' ? l : freshLearn();
  };
  let learn = readLearn();

  const listeners = new Set();
  const emit = (what) => listeners.forEach((fn) => fn(what));

  // another tab changed something
  addEventListener('storage', (e) => {
    if (e.key === SKEY) { settings = { ...DEFAULTS, ...(migrate(read(SKEY)) || {}) }; emit('settings'); }
    if (e.key === PKEY || e.key === null) {
      progress = read(PKEY) || { v: 1, drills: {} };
      if (!progress.drills) progress = { v: 1, drills: {} };
      emit('progress');
    }
    if (e.key === LKEY || e.key === null) { learn = readLearn(); emit('learn'); }
  });

  window.MTStore = {
    get: (k) => settings[k],
    set(k, v) { settings[k] = v; write(SKEY, settings); emit('settings'); },
    level: (drill) => settings.levels[drill] || 'easy',
    setLevel(drill, level) { settings.levels = { ...settings.levels, [drill]: level }; write(SKEY, settings); },
    // live state object for a drill (mutate with Theory.record, then save())
    drill(id) {
      const d = progress.drills[id];
      if (d && typeof d.items === 'object') return d;
      return (progress.drills[id] = window.Theory.newDrill());
    },
    all: () => progress.drills,
    save() { write(PKEY, progress); emit('progress'); },
    reset(id) {
      if (id) delete progress.drills[id]; else progress = { v: 1, drills: {} };
      write(PKEY, progress);
      emit('progress');
    },
    // lessons finished and tunes played (mutate, then saveLearn())
    learn: () => learn,
    saveLearn() { write(LKEY, learn); emit('learn'); },
    resetLearn() { learn = freshLearn(); write(LKEY, learn); emit('learn'); },
    // everything this app saved: settings, drill progress, lessons and songs (not the site theme)
    resetAll() {
      settings = { ...DEFAULTS };
      progress = { v: 1, drills: {} };
      learn = freshLearn();
      for (const key of [SKEY, PKEY, LKEY]) { try { localStorage.removeItem(key); } catch { /* storage blocked */ } }
      emit('settings'); emit('progress'); emit('learn');
    },
    on: (fn) => listeners.add(fn),
  };
})();

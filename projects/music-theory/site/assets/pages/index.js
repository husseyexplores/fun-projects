/* Home: free-play keyboard and a one-line progress summary. */
(() => {
  'use strict';
  const T = Theory, { $ } = MTUI;

  document.addEventListener('DOMContentLoaded', () => {
    const out = $('#played');
    const recent = [];
    new MTUI.Keyboard($('#kb'), {
      from: 48, to: 83,
      onKey(m) {
        const n = T.fromMidi(m);
        recent.push(n);
        if (recent.length > 2) recent.shift();
        let text = T.label(n) + n.oct;
        if (recent.length === 2 && T.midi(recent[0]) !== T.midi(recent[1])) {
          // name the gap from the previous note (by semitones; spelled from the default names)
          const semis = Math.abs(T.midi(recent[1]) - T.midi(recent[0]));
          if (semis <= 12) {
            const id = Object.keys(T.INTERVALS).find((k) => k !== 'TT' && T.INTERVALS[k].semis === semis && /^[PMm]/.test(k)) || 'A4';
            text += '  ·  ' + (semis === 6 ? 'tritone' : T.INTERVALS[id].name.toLowerCase()) + ' from ' + T.label(recent[0]) + recent[0].oct;
          }
        }
        out.textContent = text;
      },
    });
    const all = MTStore.all();
    const answered = Object.values(all).reduce((t, d) => t + d.answered, 0);
    const correct = Object.values(all).reduce((t, d) => t + d.correct, 0);
    const learned = Object.keys(MTStore.learn().lessons).length;
    if (learned) $('#lessons-sum').textContent = `${learned} of ${MTLearn.LESSONS.length} done. Pick up where you left off.`;
    if (answered) $('#progress-sum').textContent = `${answered} answered so far, ${Math.round((100 * correct) / answered)}% right. See accuracy and streaks for each drill.`;
  });
})();

/* "Which knot should I use?": a short question tree that ends in one or two suggestions with reasons.
 * Suggestions naming knots that are not in the app are skipped, so the tree can mention future knots. */
(() => {
  'use strict';

  const { BY, h, link, picture, esc } = window.KnotsUI;
  const S = (id, why) => ({ id, why });

  const TREE = {
    start: { q: 'What do you need to do?', opts: [
      ['Stop a rope end pulling through a hole or device', 'stop'],
      ['Join two ropes or tapes', 'join'],
      ['Tie a rope to a post, rail, ring, tree or cleat', 'tie'],
      ['Make a loop that will not slip', 'loop'],
      ['Grip a pole or another rope so it can take a pull along it', 'grip'],
      ['Hold a bundle, bag or roll closed', 'bind'],
      ['Tie fishing line to a hook or lure', 'fish'],
    ] },
    stop: { q: 'Will you want to untie it again?', opts: [
      ['Yes, easily, even after it has been pulled hard', [S('figure-eight', 'Bulky enough to stop most holes, and it never jams.')]],
      ['No, it can stay (or it is thin cord)', [S('overhand', 'The smallest stopper; it jams, which is fine when it stays.'), S('figure-eight', 'If the hole is bigger, use the bulkier figure-eight.')]],
      ['I want to pull one end and have it fall apart', [S('slip-knot', 'A slipped overhand: pull the short end and it is gone.')]],
    ] },
    join: { q: 'What are you joining?', opts: [
      ['Two ordinary ropes', 'join2'],
      ['A thick rope to a thin one', [S('sheet-bend', 'Made for ropes of different size: the bight goes in the thicker rope.'), S('double-sheet-bend', 'Use the double version if the thin rope is much thinner or slippery.')]],
      ['Flat webbing (tape)', [S('water-knot', 'The standard tape join. Leave long tails and check it every time.')]],
      ['Climbing rope or cord, for a life-safety use', [S('double-fishermans', 'A very secure join for round rope and accessory cord. Get trained before relying on it.')]],
      ['Fishing line', [S('double-uni', 'Joins two lines, even of different thickness.')]],
    ] },
    join2: { q: 'Will the join be shaken, jerked, or go slack and tight?', opts: [
      ['No, it will take a steady pull', [S('sheet-bend', 'Quick, easy to untie and good for a steady load.')]],
      ['Yes, or I am not sure', [S('double-sheet-bend', 'The extra turn makes it much harder to shake loose.'), S('double-fishermans', 'For a join that must not come undone and will stay tied.')]],
      ['It is just two ends of one cord around a bundle', [S('reef', 'A flat binding knot. Never use it to join two loaded ropes.')]],
    ] },
    tie: { q: 'What are you tying to?', opts: [
      ['A post, rail, ring or tree, with a steady pull', 'tie2'],
      ['A boat cleat', [S('cleat-hitch', 'The standard dock line hitch; always quick to release.')]],
      ['An anchor or a ring, with jerky wet loads', [S('anchor-bend', 'Stays put when the line jerks and goes slack.')]],
      ['A log or bundle I want to drag', [S('timber-hitch', 'Grips under load and falls apart when the pull stops.')]],
      ['A tent peg, to make an adjustable guy line', [S('taut-line-hitch', 'Slide it to tighten the line; it holds where you leave it.')]],
      ['A rail or hook, and I need to pull the line really tight (roof racks, tarps)', [S('truckers-hitch', 'Its loop works like a pulley, so you can pull the line much tighter.')]],
    ] },
    tie2: { q: 'What matters most?', opts: [
      ['Holding a heavy or changing load, and untying it under load', [S('round-turn', 'The round turn takes the load, so you can release it even while it is pulled.')]],
      ['Quick to tie, light load', [S('two-half-hitches', 'Simple and dependable for a steady pull.'), S('clove-hitch', 'Fast and adjustable, but add half hitches if it matters.')]],
      ['Adjusting it often, or starting a lashing', [S('clove-hitch', 'Quick to tie and to adjust; the usual start and end of lashings.')]],
      ['The pull is along the pole, not across it', [S('rolling-hitch', 'Its two riding turns grip against a pull along the pole.')]],
    ] },
    loop: { q: 'Where does the loop go?', opts: [
      ['At the end of the rope', 'loopEnd'],
      ['Around something I cannot drop a loop over (a tree, a harness)', [S('figure-eight-follow-through', 'Tie a figure-eight first, pass the end round, then follow it back.'), S('bowline', 'Unties easily after a load, but can loosen when slack.')]],
      ['In the middle of a rope', [S('alpine-butterfly', 'A loop in the middle that can be pulled in any direction.'), S('figure-eight-loop', 'Tied on a bight, anywhere along the rope.')]],
      ['I want to adjust its size (guy lines)', [S('taut-line-hitch', 'An adjustable loop around a peg that holds where you slide it.')]],
    ] },
    loopEnd: { q: 'Is it for climbing, rescue or anything holding a person?', opts: [
      ['Yes', [S('figure-eight-loop', 'The standard, easy-to-check loop. Get trained before relying on it.')]],
      ['No, and I want it easy to untie', [S('bowline', 'Holds well and unties easily, even after a heavy pull.')]],
      ['No, but it must not loosen when slack or shaken', [S('figure-eight-loop', 'It does not shake loose, but it is harder to untie after a load.')]],
    ] },
    grip: { q: 'What are you gripping?', opts: [
      ['A pole, spar or rail', [S('rolling-hitch', 'Two turns over the standing part grip against a pull along the pole.')]],
      ['Another rope, for climbing or rescue', [S('prusik', 'A loop of thinner cord that grips the rope when loaded and slides when not. Get trained first.')]],
      ['The same rope, to tension a line', [S('taut-line-hitch', 'Grips its own standing part, so the loop holds the size you set.')]],
    ] },
    bind: { q: 'How should it come undone?', opts: [
      ['Easily, by pulling one end', [S('reef', 'Flat and neat; pull one end back to release it.'), S('slip-knot', 'Quick release with one pull.')]],
      ['It should grip tight and stay (bag necks, hose clamps)', [S('constrictor', 'Grips hard; often cut off rather than untied.')]],
    ] },
    fish: { q: 'What kind of line?', opts: [
      ['Monofilament, everyday knot', [S('improved-clinch', 'The classic hook knot for mono; wet it before tightening.'), S('uni-knot', 'Very versatile, and also the basis of the double uni.')]],
      ['Braided line, or I want the strongest', [S('palomar', 'Simple and strong, and good with braid.')]],
      ['A fixed loop in the line', [S('surgeons-loop', 'Quick and strong loop for leaders and droppers.')]],
    ] },
  };

  // an answer is shown only if it leads to at least one knot that is in the app
  const valid = (next) => (typeof next === 'string' ? TREE[next].opts.some(([, n]) => valid(n)) : next.some((x) => BY[x.id]));

  const wizard = document.getElementById('wizard');
  const result = document.getElementById('result');
  let path = [];

  function render() {
    const node = TREE[path.length ? path[path.length - 1].next : 'start'];
    result.replaceChildren();
    const trail = path.map((p, i) => h('li', {}, h('button', { type: 'button', class: 'linkish', onclick: () => { path = path.slice(0, i); render(); } }, p.label)));
    if (node) {
      wizard.replaceChildren(
        path.length ? h('ol', { class: 'trail', 'aria-label': 'Your answers' }, ...trail) : '',
        h('h2', { class: 'h-card' }, node.q),
        h('div', { class: 'answers' }, ...node.opts.filter(([, n]) => valid(n)).map(([label, next]) => h('button', { type: 'button', onclick: () => choose(label, next) }, label))),
        path.length ? h('button', { type: 'button', class: 'linkish', onclick: () => { path.pop(); render(); } }, '← Back') : '');
      wizard.querySelector('.answers button').focus({ preventScroll: true });
    }
  }

  function choose(label, next) {
    if (typeof next === 'string') { path.push({ label, next }); render(); return; }
    path.push({ label, next: null });
    const picks = next.filter((s) => BY[s.id]);
    wizard.replaceChildren(
      h('ol', { class: 'trail', 'aria-label': 'Your answers' }, ...path.map((p, i) => h('li', {}, h('button', { type: 'button', class: 'linkish', onclick: () => { path = path.slice(0, i); render(); } }, p.label)))),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => { path.pop(); render(); } }, '← Change answer'), h('button', { type: 'button', onclick: () => { path = []; render(); } }, 'Start over')));
    if (!picks.length) {
      result.replaceChildren(h('p', { class: 'card' }, 'That knot is not in the app yet. Try a different answer.'));
      return;
    }
    result.replaceChildren(h('h2', {}, picks.length > 1 ? 'Try these' : 'Try this'),
      h('div', { class: 'picks' }, ...picks.map((s, i) => {
        const k = BY[s.id];
        const a = h('a', { class: 'card pick' + (i === 0 ? ' best' : ''), href: link(k.id) });
        a.innerHTML = `<span class="pick-pic">${picture(k)}</span><span class="pick-body"><b>${esc(k.name)}</b>${i === 0 && picks.length > 1 ? ' <span class="best-tag">Best fit</span>' : ''}<span>${esc(s.why)}</span><span class="note">When not to use it: ${esc(k.avoid)}</span></span>`;
        return a;
      })));
    result.querySelector('a').focus({ preventScroll: true });
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  render();
})();

/* Which line the page follows (window.LineMode): "eve" (mothers -> daughters, mtDNA) or
 * "adam" (fathers -> sons, Y chromosome). Kept in the URL as ?line=adam so each one can be linked.
 * Loaded in <head>: it sets <html data-line="…"> before the page draws, so the CSS can show the
 * right text (.only-eve / .only-adam) and colors without a flash.
 */
(() => {
  'use strict';

  const MODES = {
    eve: {
      title: 'Mitochondrial Eve',
      mrca: 'Eve',
      carrier: 'woman', carriers: 'women', Carriers: 'Women',
      others: 'sons', Others: 'Sons',
      otherSymbol: '♂',
      side: 'maternal',
      dna: 'mtDNA',
    },
    adam: {
      title: 'Y-chromosome Adam',
      mrca: 'Adam',
      carrier: 'man', carriers: 'men', Carriers: 'Men',
      others: 'daughters', Others: 'Daughters',
      otherSymbol: '♀',
      side: 'paternal',
      dna: 'Y-chromosome',
    },
  };

  const root = document.documentElement;

  function fromUrl() {
    try { return new URLSearchParams(location.search).get('line') === 'adam' ? 'adam' : 'eve'; } catch { return 'eve'; }
  }

  /** URL of this page showing `line`, keeping any other query parameters and the hash. */
  function urlFor(line) {
    const params = new URLSearchParams(location.search);
    params.set('line', line);
    return location.pathname + '?' + params + location.hash;
  }

  const current = () => (root.dataset.line === 'adam' ? 'adam' : 'eve');
  function set(line) {
    root.dataset.line = line === 'adam' ? 'adam' : 'eve';
    document.title = `${MODES[current()].title} · Eve & Adam`;
  }

  set(fromUrl());
  window.LineMode = { MODES, fromUrl, urlFor, current, set };
})();

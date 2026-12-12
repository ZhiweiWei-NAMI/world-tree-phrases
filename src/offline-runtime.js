// Public, text-only package. Word speech uses a local browser voice when available.
(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('xy-content').textContent);
  window.XY_DATA = data;
  window.XY_RECOVERY_CAPS = Object.freeze({ listening: false, lexicalOnly: true });
  window.XY_OFFLINE = Object.freeze({
    getVocabulary: async () => data.referenceWords,
    playPronunciation: async () => false,
    playListening: async () => false,
    stopPronunciation() {}
  });
})();

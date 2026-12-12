/* Original, entirely local UI percussion. Keyboard/real taps and opt-in only. */
(() => {
  'use strict';
  let opted = false, busy = false, ac = null, paper = null, current = null, request = 0;
  const now = () => globalThis.performance?.now() ?? Date.now();
  function stop() {
    ++request;
    const c = current;
    current = null;
    if (c) {
      try { c.master.gain.setTargetAtTime(0, ac.currentTime, .005); } catch {}
      for (const n of c.nodes) { try { n.stop(ac.currentTime + .012); } catch {} }
    }
  }
  function enable(on) {
    opted = on === true;
    if (!opted) stop();
    return opted;
  }
  function setListening(on) {
    busy = on === true;
    if (busy) stop();
  }
  function noiseBuffer() {
    if (paper) return paper;
    paper = ac.createBuffer(1, Math.round(ac.sampleRate * .14), ac.sampleRate);
    const data = paper.getChannelData(0);
    let rng = 87433, low = 0;
    for (let i = 0; i < data.length; ++i) {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const white = rng / 2147483648 - 1;
      low = low * .85 + white * .15;
      data[i] = white * .38 + low * .38;
    }
    return paper;
  }
  function env(g, at, sustain, end) {
    g.setValueAtTime(.0001, at);
    g.exponentialRampToValueAtTime(sustain, at + .012);
    g.exponentialRampToValueAtTime(.0001, at + end);
  }
  function shapedTone(mix, notes, at, nodes) {
    for (const [offset, frequency, tail, strength] of notes) {
      const t = at + offset;
      const osc = ac.createOscillator(), gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, t);
      osc.frequency.exponentialRampToValueAtTime(frequency * .985, t + tail);
      env(gain.gain, t, strength, tail);
      osc.connect(gain); gain.connect(mix);
      osc.start(t); osc.stop(t + tail + .005);
      nodes.push(osc);
    }
  }
  async function play(kind, event) {
    if (!opted || busy || document.hidden || event?.isTrusted !== true || !['flip','plant'].includes(kind)) return false;
    // A click also covers native keyboard activation via an actual button.
    if (!['click','pointerup','keydown'].includes(event.type)) return false;
    if (!ac) {
      const ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!ctor) return false;
      try { ac = new ctor(); } catch { return false; }
    }
    const startRequest = now();
    stop();
    const token = request;
    try {
      if (ac.state !== 'running') await ac.resume();
      if (token !== request || !opted || busy || document.hidden || ac.state !== 'running' || now() - startRequest > 170) return false;
      const at = ac.currentTime + .008, master = ac.createGain(), nodes = [];
      master.gain.setValueAtTime(kind === 'flip' ? .095 : .105, at);
      master.connect(ac.destination);
      if (kind === 'flip') {
        const src = ac.createBufferSource(), band = ac.createBiquadFilter(), gain = ac.createGain();
        src.buffer = noiseBuffer(); band.type = 'bandpass'; band.frequency.setValueAtTime(780, at);
        band.frequency.exponentialRampToValueAtTime(1580, at+.04);
        band.frequency.exponentialRampToValueAtTime(660, at+.112);
        band.Q.value = .7; env(gain.gain, at,.5,.131);
        src.connect(band); band.connect(gain); gain.connect(master);
        src.start(at); src.stop(at + .14); nodes.push(src);
        shapedTone(master, [[.065, 157,.056,.17]], at,nodes);
      } else {
        shapedTone(master, [[0,261.63,.10,.48],[.048,440,.16,.16]], at,nodes);
      }
      current = {master,nodes};
      const last=kind === 'flip' ? nodes[0] : nodes[nodes.length-1];
      last.addEventListener('ended', () => {
        try { master.disconnect(); } catch {}
        if (current?.master === master) current = null;
      }, {once:true});
      return true;
    } catch { return false; }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('pagehide', stop);
  globalThis.GreenhouseAudio = Object.freeze({ enable,setListening,play,stop });
})();

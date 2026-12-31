'use strict';
// Every sound is made here with the browser's synthesizer, so there are no audio files to load.
const sounds = (() => {
  let ctx = null, out = null, hiss = null, fanfare = null;

  function wake() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!ctx) {
      ctx = new Ctx();
      const even = ctx.createDynamicsCompressor(); // keeps overlapping sounds from crackling
      even.threshold.value = -9;
      even.knee.value = 6;
      even.ratio.value = 8;
      even.release.value = 0.12;
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(even).connect(ctx.destination);
      hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return true;
  }

  // One note. `to` slides the pitch, `hold` is how much of the note stays loud before it fades.
  function note(freq, { at = 0, length = 0.2, level = 0.2, type = 'sine', to = freq, slide = length, hold = 0, attack = 0.006, into = out } = {}) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + 0.01 + at;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + slide);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.setValueAtTime(level, t + Math.max(attack, length * hold));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(into);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  // A struck bell: the main note with quieter, shorter overtones
  const bell = (freq, at, length, level) =>
    [[1, 1, 1], [2.01, .45, .6], [3.02, .2, .35], [5.4, .08, .15]].forEach(([k, loud, long]) =>
      note(freq * k, { at, length: length * long, level: level * loud }));

  const TUNE = [523, 587, 659, 784, 880, 1047]; // each player has their own note

  const all = {
    add(player = 0) {
      const f = TUNE[player % 6];
      note(f * .6, { to: f, slide: .05, length: .18, level: .55, type: 'triangle', hold: .3 });
      note(f * 1.5, { at: .07, length: .3, level: .36, hold: .15 });
      note(f * 3, { at: .07, length: .1, level: .05 });
    },
    remove() {
      note(440, { to: 175, length: .26, level: .55, type: 'triangle', hold: .3 });
      note(150, { at: .1, to: 80, length: .16, level: .3 });
    },
    // Two equal bells, then both together
    draw() {
      bell(659, .2, .5, .26);
      bell(659, .4, .5, .26);
      bell(659, .64, 1.1, .2);
      bell(988, .64, 1.1, .2);
    },
    win() {
      all.hush();
      fanfare = ctx.createGain();
      fanfare.gain.value = .55;
      const soften = ctx.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 3200;
      soften.connect(fanfare).connect(out);
      const brass = (f, at, length, level, type = 'sawtooth') => note(f, { at, length, level, type, hold: .6, attack: .02, into: soften });
      // Brass call: C C C E, G, E, then a held C major chord with sparkle on top
      [[523, 0, .13], [523, .15, .13], [523, .3, .13], [659, .45, .28], [784, .75, .28], [659, 1.05, .16]]
        .forEach(([f, at, long]) => { brass(f, at, long, .22); brass(f / 2, at, long, .14); });
      [262, 392, 523, 659, 784].forEach(f => brass(f, 1.25, 1.6, .13));
      [1047, 1319, 1568, 2093, 1568, 2093, 2637].forEach((f, k) => brass(f, 1.35 + k * .11, .22, .1, 'triangle'));
    },
    hush() {
      if (fanfare) fanfare.gain.setTargetAtTime(0, ctx.currentTime, .05);
      fanfare = null;
    }
  };

  // Pages add their own sounds with extend()
  return {
    play(name, ...args) { if (wake()) all[name](...args); },
    hush() { if (ctx) all.hush(); },
    extend(make) { Object.assign(all, make({ note, bell, get ctx() { return ctx; }, get out() { return out; }, get hiss() { return hiss; } })); }
  };
})();

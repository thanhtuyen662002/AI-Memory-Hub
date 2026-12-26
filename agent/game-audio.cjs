"use strict";

function installAudio() {
  if (window.__audioTapInstalled) return;
  window.__audioTapInstalled = true;
  const taps = new Map();
  window.__audioTaps = taps;
  window.__signalPeak = 0;
  const samples = new Float32Array(256);
  setInterval(() => {
    for (const [ctx, a] of taps) {
      if (ctx.state !== "running") continue;
      a.getFloatTimeDomainData(samples);
      for (const n of samples)
        window.__signalPeak = Math.max(window.__signalPeak, Math.abs(n));
    }
  }, 50);
  const proto = typeof AudioNode !== "undefined" && AudioNode.prototype;
  if (!proto || !proto.connect) return;
  const origConnect = proto.connect;
  proto.connect = function connect(dest, output) {
    const res = origConnect.apply(this, arguments);
    try {
      if (
        dest &&
        typeof AudioDestinationNode !== "undefined" &&
        dest instanceof AudioDestinationNode &&
        this.context
      ) {
        let analyser = taps.get(this.context);
        if (!analyser) {
          analyser = this.context.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.2;
          taps.set(this.context, analyser);
        }
        if (typeof output === "number")
          origConnect.call(this, analyser, output);
        else origConnect.call(this, analyser);
      }
    } catch (_) {}
    return res;
  };
}

async function sampleAudio(page) {
  return page.evaluate(async () => {
    const taps = window.__audioTaps
      ? Array.from(window.__audioTaps.entries())
      : [];
    const bufs = taps.map(([, a]) => new Float32Array(a.fftSize));
    let peak = 0;
    let maxRms = 0;
    let rmsSum = 0;
    let samples = 0;
    const end = performance.now() + 700;
    while (performance.now() < end) {
      let frameRms = 0;
      let active = false;
      for (let i = 0; i < taps.length; i++) {
        const [ctx, analyser] = taps[i];
        if (!ctx || ctx.state !== "running") continue;
        active = true;
        const buf = bufs[i];
        analyser.getFloatTimeDomainData(buf);
        let sq = 0;
        for (let j = 0; j < buf.length; j++) {
          const v = Math.abs(buf[j]);
          if (v > peak) peak = v;
          sq += v * v;
        }
        const rms = Math.sqrt(sq / buf.length);
        if (rms > frameRms) frameRms = rms;
      }
      if (active) {
        if (frameRms > maxRms) maxRms = frameRms;
        rmsSum += frameRms;
        samples++;
      }
      await new Promise((r) => setTimeout(r, 35));
    }
    const audios = Array.from(document.querySelectorAll("audio"));
    const playingAudioElements = audios.filter(
      (a) => !a.paused && !a.ended && a.readyState > 2,
    ).length;
    const runningContexts = taps.filter(
      ([c]) => c && c.state === "running",
    ).length;
    return {
      contexts: taps.length,
      runningContexts,
      peakSinceLoad: window.__signalPeak,
      peak,
      maxRms,
      avgRms: samples ? rmsSum / samples : 0,
      audioElements: audios.length,
      playingAudioElements,
    };
  });
}

module.exports = { installAudio, sampleAudio };

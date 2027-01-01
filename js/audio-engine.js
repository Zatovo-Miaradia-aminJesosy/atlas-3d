/**
 * StemLab Studio Audio Engine
 * Client-side Web Audio API processor for:
 *  1) Vocal & Instrument Separation (Mid/Side matrix + multi-band crossovers)
 *  2) 4-Voice Choir Separation (Basse, 3e Voix / Tenor, 2e Voix / Alto, 1ere Voix / Soprano)
 *  3) Instrument-Grade Filtering & Parametric EQ + Harmonic Saturation
 *  4) Offline 16-bit WAV Export per stem or full mix
 */
class StemAudioEngine {
  constructor() {
    this.ctx = null;
    this.buffer = null;
    this.source = null;
    this.isPlaying = false;
    this.startTime = 0;
    this.pauseOffset = 0;
    this.activeMode = 'stems'; // 'stems' | 'choir' | 'filter'
    this.masterVolume = 0.85;
    this.isolationStrength = 0.72; // 0.0 to 1.0 (Mid/Side & Q sharpness)

    // Channel states for Stems mode
    this.stems = {
      vocals: { id: 'vocals', label: 'Voix Lead', band: 'Mid · 180 Hz – 4.8 kHz', color: '#06B6D4', gain: 1.0, pan: 0, mute: false, solo: false },
      instruments: { id: 'instruments', label: 'Instruments', band: 'Side Stereo · Complet', color: '#6366F1', gain: 1.0, pan: 0, mute: false, solo: false },
      drums: { id: 'drums', label: 'Batterie & Perc.', band: 'Sub + Transitoires Aigus', color: '#F59E0B', gain: 1.0, pan: 0, mute: false, solo: false },
      bass: { id: 'bass', label: 'Basse', band: 'Graves · 20 – 190 Hz', color: '#10B981', gain: 1.0, pan: 0, mute: false, solo: false }
    };

    // Channel states for 4-Voice Choir mode
    this.choir = {
      bass: { id: 'bass', label: 'Basse', band: '65 – 230 Hz', color: '#6366F1', gain: 1.0, pan: -0.25, mute: false, solo: false, low: 65, high: 230 },
      tenor: { id: 'tenor', label: '3ème Voix (Ténor)', band: '220 – 540 Hz', color: '#0EA5E9', gain: 1.0, pan: 0.25, mute: false, solo: false, low: 220, high: 540 },
      alto: { id: 'alto', label: '2ème Voix (Alto)', band: '500 – 1300 Hz', color: '#10B981', gain: 1.0, pan: -0.3, mute: false, solo: false, low: 500, high: 1300 },
      soprano: { id: 'soprano', label: '1ère Voix (Soprano)', band: '1200 – 4800 Hz', color: '#06B6D4', gain: 1.0, pan: 0.0, mute: false, solo: false, low: 1200, high: 4800 }
    };

    // Instrument EQ / Filter parameters
    this.eq = {
      hpf: 20,
      lpf: 20000,
      lowGain: 0,
      midFreq: 1000,
      midGain: 0,
      midQ: 1.0,
      highGain: 0,
      notchFreq: 0,
      notchQ: 4.0,
      drive: 0
    };

    this.nodes = {};
    this.channelAnalysers = {};
    this.masterAnalyser = null;
    this.freqData = null;
    this.timeData = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  async loadFile(file) {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.stop();
    this.buffer = decoded;
    this.pauseOffset = 0;
    return {
      name: file.name,
      duration: decoded.duration,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels
    };
  }

  /**
   * Generates a rich stereo polyphonic demo track with:
   * - Centered Basse, 3e Voix (Tenor), 2e Voix (Alto), 1ere Voix (Soprano)
   * - Wide stereo piano/pad chords & percussion
   */
  generateDemoTrack() {
    const ctx = this.ensureContext();
    const sr = ctx.sampleRate;
    const duration = 12;
    const len = sr * duration;
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);

    // 4 chords (3s each): Cmaj - Am - Fmaj - Gmaj
    const progression = [
      { bass: 110.0, tenor: 261.63, alto: 523.25, soprano: 1318.5, pad: [261.63, 329.63, 392.0] },
      { bass: 98.0,  tenor: 293.66, alto: 587.33, soprano: 1479.98, pad: [220.0, 261.63, 329.63] },
      { bass: 87.31, tenor: 349.23, alto: 698.46, soprano: 1567.98, pad: [174.61, 220.0, 261.63] },
      { bass: 123.47, tenor: 329.63, alto: 659.25, soprano: 1760.0, pad: [196.0, 246.94, 293.66] }
    ];

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const barIdx = Math.min(3, Math.floor(t / 3));
      const barT = t % 3;
      const chord = progression[barIdx];

      // Smooth voice envelope
      const env = Math.min(1, barT / 0.08) * Math.min(1, (3 - barT) / 0.12);
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.2 * t);

      // 1. Centered Basse Vocale (warm low fundamental)
      const bassSig = (Math.sin(2 * Math.PI * chord.bass * t) * 0.75 +
        Math.sin(2 * Math.PI * chord.bass * 2 * t) * 0.25) * 0.22 * env;

      // 2. Centered 3e Voix / Tenor (~260-350 Hz)
      const tenorSig = (Math.sin(2 * Math.PI * chord.tenor * vib * t) * 0.7 +
        Math.sin(2 * Math.PI * chord.tenor * 2 * t) * 0.15) * 0.15 * env;

      // 3. Centered 2e Voix / Alto (~520-700 Hz)
      const altoSig = (Math.sin(2 * Math.PI * chord.alto * vib * t) * 0.8 +
        Math.sin(2 * Math.PI * chord.alto * 1.5 * t) * 0.1) * 0.14 * env;

      // 4. Centered 1ere Voix / Soprano Lead (bright melodic presence ~1.3-1.8 kHz)
      const melodyGate = (Math.sin(2 * Math.PI * 1.333 * t) > -0.25) ? 1 : 0.35;
      const sopSig = (Math.sin(2 * Math.PI * chord.soprano * vib * t) * 0.65 +
        Math.sin(2 * Math.PI * chord.soprano * 2 * t) * 0.12) * 0.11 * env * melodyGate;

      // Stereo wide instruments (opposite phase spread for real Side signal)
      let instL = 0;
      let instR = 0;
      for (let c = 0; c < chord.pad.length; c++) {
        const f = chord.pad[c];
        const phaseOffset = c * 0.8;
        instL += Math.sin(2 * Math.PI * f * t + phaseOffset) * 0.08 * env;
        instR += Math.sin(2 * Math.PI * f * t - phaseOffset + 1.2) * 0.08 * env;
      }

      // Kick drum every 0.5s
      const beatT = t % 0.5;
      const kickEnv = Math.exp(-beatT * 24);
      const kickFreq = 52 + 90 * Math.exp(-beatT * 35);
      const kick = Math.sin(2 * Math.PI * kickFreq * beatT) * kickEnv * 0.28;

      // Hi-hat every 0.25s (high-frequency noise burst)
      const hatT = t % 0.25;
      const hatEnv = Math.exp(-hatT * 60);
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const hat = noise * hatEnv * 0.07;

      L[i] = Math.max(-0.95, Math.min(0.95, bassSig + tenorSig + altoSig + sopSig + instL + kick + hat * 0.9));
      R[i] = Math.max(-0.95, Math.min(0.95, bassSig + tenorSig + altoSig + sopSig + instR + kick + hat * 1.1));
    }

    this.stop();
    this.buffer = buf;
    this.pauseOffset = 0;
    return {
      name: 'Démo Polyphonique — 4 Voix & Instruments',
      duration: buf.duration,
      sampleRate: buf.sampleRate,
      channels: buf.numberOfChannels
    };
  }

  getCurrentTime() {
    if (!this.buffer) return 0;
    if (!this.isPlaying) return Math.min(this.pauseOffset, this.buffer.duration);
    return Math.min(this.ctx.currentTime - this.startTime, this.buffer.duration);
  }

  setMode(mode) {
    this.activeMode = mode;
    if (this.isPlaying) {
      const offset = this.getCurrentTime();
      this._buildAndStart(offset);
    }
  }

  setIsolation(val) {
    this.isolationStrength = Math.max(0, Math.min(1, val));
    if (this.isPlaying) {
      this._updateGraphParams();
    }
  }

  setMasterVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1.5, val));
    if (this.nodes.masterGain && this.ctx) {
      this.nodes.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  setChannelParam(group, id, param, value) {
    const ch = this[group] && this[group][id];
    if (!ch) return;
    ch[param] = value;
    if (this.isPlaying) {
      this._updateChannelGains(group);
    }
  }

  setChoirCrossover(id, low, high) {
    const ch = this.choir[id];
    if (!ch) return;
    ch.low = low;
    ch.high = high;
    ch.band = `${Math.round(low)} – ${Math.round(high)} Hz`;
    if (this.isPlaying && this.activeMode === 'choir') {
      this._updateGraphParams();
    }
  }

  setEqParam(param, value) {
    this.eq[param] = value;
    if (this.isPlaying) {
      this._updateEqNodes();
    }
  }

  applyPreset(preset) {
    Object.keys(this.eq).forEach((k) => {
      if (typeof preset[k] === 'number') this.eq[k] = preset[k];
    });
    if (this.isPlaying) this._updateEqNodes();
  }

  _makeDistortionCurve(amount) {
    const samples = 1024;
    const curve = new Float32Array(samples);
    const k = amount * 1.4;
    if (k <= 0.01) {
      for (let i = 0; i < samples; i++) curve[i] = (i * 2) / (samples - 1) - 1;
      return curve;
    }
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  _buildGraph(ctx, sourceNode, destination, mode, exportOnlyChannel = null) {
    const masterGain = ctx.createGain();
    masterGain.gain.value = exportOnlyChannel ? 1.0 : this.masterVolume;

    // Master EQ / Instrument Filter chain
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = Math.max(20, this.eq.hpf);
    hpf.Q.value = 0.707;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(20000, this.eq.lpf);
    lpf.Q.value = 0.707;

    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 140;
    lowShelf.gain.value = this.eq.lowGain;

    const midPeak = ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = this.eq.midFreq;
    midPeak.gain.value = this.eq.midGain;
    midPeak.Q.value = this.eq.midQ;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 5500;
    highShelf.gain.value = this.eq.highGain;

    const notch = ctx.createBiquadFilter();
    notch.type = this.eq.notchFreq > 25 ? 'notch' : 'allpass';
    notch.frequency.value = this.eq.notchFreq > 25 ? this.eq.notchFreq : 1000;
    notch.Q.value = this.eq.notchFreq > 25 ? this.eq.notchQ : 0.0001;

    const shaper = ctx.createWaveShaper();
    shaper.curve = this._makeDistortionCurve(this.eq.drive);
    shaper.oversample = '2x';

    // Connect master chain
    hpf.connect(lpf);
    lpf.connect(lowShelf);
    lowShelf.connect(midPeak);
    midPeak.connect(highShelf);
    highShelf.connect(notch);
    notch.connect(shaper);
    shaper.connect(masterGain);

    let masterAnalyser = null;
    if (ctx.createAnalyser) {
      masterAnalyser = ctx.createAnalyser();
      masterAnalyser.fftSize = 2048;
      masterAnalyser.smoothingTimeConstant = 0.82;
      masterGain.connect(masterAnalyser);
      masterAnalyser.connect(destination);
    } else {
      masterGain.connect(destination);
    }

    const eqNodes = { hpf, lpf, lowShelf, midPeak, highShelf, notch, shaper, masterGain };
    const chNodes = {};
    const analysers = {};

    const createChannelChain = (group, id, inputNode) => {
      const g = ctx.createGain();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const ch = this[group][id];
      const anySolo = Object.values(this[group]).some((c) => c.solo);

      let effGain = 0;
      if (exportOnlyChannel) {
        effGain = exportOnlyChannel === id ? 1.0 : 0.0;
      } else if (anySolo) {
        effGain = ch.solo ? ch.gain : 0;
      } else {
        effGain = ch.mute ? 0 : ch.gain;
      }
      g.gain.value = effGain;

      if (panner) {
        panner.pan.value = ch.pan || 0;
        inputNode.connect(g);
        g.connect(panner);
        panner.connect(hpf);
      } else {
        inputNode.connect(g);
        g.connect(hpf);
      }

      if (ctx.createAnalyser) {
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        g.connect(an);
        analysers[id] = an;
      }
      chNodes[id] = { gain: g, panner };
    };

    if (mode === 'stems') {
      const splitter = ctx.createChannelSplitter(2);
      sourceNode.connect(splitter);

      // Mid signal (L + R) * 0.5
      const midSum = ctx.createGain();
      const lToMid = ctx.createGain(); lToMid.gain.value = 0.5;
      const rToMid = ctx.createGain(); rToMid.gain.value = 0.5;
      splitter.connect(lToMid, 0);
      splitter.connect(rToMid, 1);
      lToMid.connect(midSum);
      rToMid.connect(midSum);

      // Side signal (L - R) * 0.5 (stereo instruments)
      const sideSum = ctx.createGain();
      const lToSide = ctx.createGain(); lToSide.gain.value = 0.5 + this.isolationStrength * 0.45;
      const rToSide = ctx.createGain(); rToSide.gain.value = -(0.5 + this.isolationStrength * 0.45);
      splitter.connect(lToSide, 0);
      splitter.connect(rToSide, 1);
      lToSide.connect(sideSum);
      rToSide.connect(sideSum);

      // VOCALS: centered Mid band-limited to vocal range
      const vHp = ctx.createBiquadFilter(); vHp.type = 'highpass'; vHp.frequency.value = 180; vHp.Q.value = 0.9;
      const vLp = ctx.createBiquadFilter(); vLp.type = 'lowpass'; vLp.frequency.value = 4800; vLp.Q.value = 0.9;
      const vBoost = ctx.createBiquadFilter(); vBoost.type = 'peaking'; vBoost.frequency.value = 1800; vBoost.Q.value = 1.2; vBoost.gain.value = 2.5 + this.isolationStrength * 3;
      midSum.connect(vHp); vHp.connect(vLp); vLp.connect(vBoost);
      createChannelChain('stems', 'vocals', vBoost);

      // INSTRUMENTS: wide stereo Side signal + ambient upper harmonic bed
      const iHp = ctx.createBiquadFilter(); iHp.type = 'highpass'; iHp.frequency.value = 120;
      sideSum.connect(iHp);
      createChannelChain('stems', 'instruments', iHp);

      // DRUMS: kick low-end punch + snare/hihat air
      const dLow = ctx.createBiquadFilter(); dLow.type = 'bandpass'; dLow.frequency.value = 95; dLow.Q.value = 1.6;
      const dHigh = ctx.createBiquadFilter(); dHigh.type = 'highpass'; dHigh.frequency.value = 5200; dHigh.Q.value = 0.8;
      const dMix = ctx.createGain(); dMix.gain.value = 1.2;
      sourceNode.connect(dLow); sourceNode.connect(dHigh);
      dLow.connect(dMix); dHigh.connect(dMix);
      createChannelChain('stems', 'drums', dMix);

      // BASS: focused low frequency sub & warmth
      const bLp = ctx.createBiquadFilter(); bLp.type = 'lowpass'; bLp.frequency.value = 190; bLp.Q.value = 1.1;
      const bLp2 = ctx.createBiquadFilter(); bLp2.type = 'lowpass'; bLp2.frequency.value = 190; bLp2.Q.value = 0.7;
      midSum.connect(bLp); bLp.connect(bLp2);
      createChannelChain('stems', 'bass', bLp2);

      eqNodes.lToSide = lToSide;
      eqNodes.rToSide = rToSide;
      eqNodes.vBoost = vBoost;
    } else if (mode === 'choir') {
      const qVal = 0.9 + this.isolationStrength * 2.4;
      const choirFilters = {};
      Object.values(this.choir).forEach((ch) => {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = Math.max(40, ch.low);
        hp.Q.value = qVal;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = Math.min(14000, ch.high);
        lp.Q.value = qVal;

        // Steep 24dB/oct isolation cascade
        const hp2 = ctx.createBiquadFilter();
        hp2.type = 'highpass';
        hp2.frequency.value = Math.max(40, ch.low);
        hp2.Q.value = 0.707;

        const lp2 = ctx.createBiquadFilter();
        lp2.type = 'lowpass';
        lp2.frequency.value = Math.min(14000, ch.high);
        lp2.Q.value = 0.707;

        const presence = ctx.createGain();
        presence.gain.value = 1.15;

        sourceNode.connect(hp);
        hp.connect(hp2);
        hp2.connect(lp);
        lp.connect(lp2);
        lp2.connect(presence);

        choirFilters[ch.id] = { hp, hp2, lp, lp2 };
        createChannelChain('choir', ch.id, presence);
      });
      eqNodes.choirFilters = choirFilters;
    } else {
      // 'filter' direct mode through full instrument EQ chain
      sourceNode.connect(hpf);
    }

    return { eqNodes, chNodes, analysers, masterAnalyser };
  }

  _buildAndStart(offset = 0) {
    const ctx = this.ensureContext();
    if (this.source) {
      try { this.source.onended = null; this.source.stop(); } catch (_) {}
      try { this.source.disconnect(); } catch (_) {}
    }

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = false;

    const built = this._buildGraph(ctx, src, ctx.destination, this.activeMode);
    this.nodes = built.eqNodes;
    this.chNodes = built.chNodes;
    this.channelAnalysers = built.analysers;
    this.masterAnalyser = built.masterAnalyser;
    if (this.masterAnalyser) {
      this.freqData = new Uint8Array(this.masterAnalyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.masterAnalyser.fftSize);
    }

    this.source = src;
    this.startTime = ctx.currentTime - offset;
    this.pauseOffset = offset;
    this.isPlaying = true;

    src.onended = () => {
      if (this.isPlaying && this.getCurrentTime() >= this.buffer.duration - 0.08) {
        this.isPlaying = false;
        this.pauseOffset = 0;
        if (this.onEnded) this.onEnded();
      }
    };

    src.start(0, offset);
  }

  play() {
    if (!this.buffer) return;
    if (this.isPlaying) return;
    this._buildAndStart(this.pauseOffset);
  }

  pause() {
    if (!this.isPlaying) return;
    this.pauseOffset = this.getCurrentTime();
    this.isPlaying = false;
    if (this.source) {
      try { this.source.onended = null; this.source.stop(); } catch (_) {}
    }
  }

  stop() {
    this.pauseOffset = 0;
    this.isPlaying = false;
    if (this.source) {
      try { this.source.onended = null; this.source.stop(); } catch (_) {}
    }
  }

  seek(timeSec) {
    if (!this.buffer) return;
    const clamped = Math.max(0, Math.min(this.buffer.duration - 0.01, timeSec));
    this.pauseOffset = clamped;
    if (this.isPlaying) {
      this._buildAndStart(clamped);
    }
  }

  _updateChannelGains(group) {
    if (!this.chNodes || !this.ctx) return;
    const t = this.ctx.currentTime;
    const anySolo = Object.values(this[group]).some((c) => c.solo);
    Object.values(this[group]).forEach((ch) => {
      const node = this.chNodes[ch.id];
      if (!node) return;
      const target = anySolo ? (ch.solo ? ch.gain : 0) : (ch.mute ? 0 : ch.gain);
      node.gain.gain.setTargetAtTime(target, t, 0.02);
      if (node.panner) {
        node.panner.pan.setTargetAtTime(ch.pan || 0, t, 0.02);
      }
    });
  }

  _updateGraphParams() {
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime;
    if (this.nodes.lToSide && this.nodes.rToSide) {
      this.nodes.lToSide.gain.setTargetAtTime(0.5 + this.isolationStrength * 0.45, t, 0.03);
      this.nodes.rToSide.gain.setTargetAtTime(-(0.5 + this.isolationStrength * 0.45), t, 0.03);
    }
    if (this.nodes.vBoost) {
      this.nodes.vBoost.gain.setTargetAtTime(2.5 + this.isolationStrength * 3, t, 0.03);
    }
    if (this.nodes.choirFilters) {
      const qVal = 0.9 + this.isolationStrength * 2.4;
      Object.values(this.choir).forEach((ch) => {
        const f = this.nodes.choirFilters[ch.id];
        if (!f) return;
        f.hp.frequency.setTargetAtTime(Math.max(40, ch.low), t, 0.03);
        f.hp2.frequency.setTargetAtTime(Math.max(40, ch.low), t, 0.03);
        f.lp.frequency.setTargetAtTime(Math.min(14000, ch.high), t, 0.03);
        f.lp2.frequency.setTargetAtTime(Math.min(14000, ch.high), t, 0.03);
        f.hp.Q.setTargetAtTime(qVal, t, 0.03);
        f.lp.Q.setTargetAtTime(qVal, t, 0.03);
      });
    }
  }

  _updateEqNodes() {
    if (!this.ctx || !this.nodes || !this.nodes.hpf) return;
    const t = this.ctx.currentTime;
    this.nodes.hpf.frequency.setTargetAtTime(Math.max(20, this.eq.hpf), t, 0.02);
    this.nodes.lpf.frequency.setTargetAtTime(Math.min(20000, this.eq.lpf), t, 0.02);
    this.nodes.lowShelf.gain.setTargetAtTime(this.eq.lowGain, t, 0.02);
    this.nodes.midPeak.frequency.setTargetAtTime(this.eq.midFreq, t, 0.02);
    this.nodes.midPeak.gain.setTargetAtTime(this.eq.midGain, t, 0.02);
    this.nodes.midPeak.Q.setTargetAtTime(this.eq.midQ, t, 0.02);
    this.nodes.highShelf.gain.setTargetAtTime(this.eq.highGain, t, 0.02);
    this.nodes.notch.type = this.eq.notchFreq > 25 ? 'notch' : 'allpass';
    this.nodes.notch.frequency.setTargetAtTime(this.eq.notchFreq > 25 ? this.eq.notchFreq : 1000, t, 0.02);
    this.nodes.notch.Q.setTargetAtTime(this.eq.notchFreq > 25 ? this.eq.notchQ : 0.0001, t, 0.02);
    this.nodes.shaper.curve = this._makeDistortionCurve(this.eq.drive);
  }

  getChannelLevel(id) {
    const an = this.channelAnalysers && this.channelAnalysers[id];
    if (!an || !this.isPlaying) return 0;
    const data = new Uint8Array(an.frequencyBinCount);
    an.getByteTimeDomainData(data);
    let max = 0;
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs((data[i] - 128) / 128);
      if (v > max) max = v;
    }
    return Math.min(1, max * 1.8);
  }

  getFrequencyResponse(freqs) {
    if (!this.ctx) {
      return new Float32Array(freqs.length).fill(1);
    }
    const total = new Float32Array(freqs.length).fill(1);
    const mag = new Float32Array(freqs.length);
    const phase = new Float32Array(freqs.length);

    const applyFilter = (type, freq, gain, Q) => {
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      if (typeof gain === 'number') f.gain.value = gain;
      if (typeof Q === 'number') f.Q.value = Q;
      f.getFrequencyResponse(freqs, mag, phase);
      for (let i = 0; i < freqs.length; i++) total[i] *= mag[i];
    };

    applyFilter('highpass', Math.max(20, this.eq.hpf), 0, 0.707);
    applyFilter('lowpass', Math.min(20000, this.eq.lpf), 0, 0.707);
    applyFilter('lowshelf', 140, this.eq.lowGain, 0.7);
    applyFilter('peaking', this.eq.midFreq, this.eq.midGain, this.eq.midQ);
    applyFilter('highshelf', 5500, this.eq.highGain, 0.7);
    if (this.eq.notchFreq > 25) {
      applyFilter('notch', this.eq.notchFreq, 0, this.eq.notchQ);
    }
    return total;
  }

  /**
   * Offline renders the current mix or a single isolated channel to a downloadable 16-bit WAV Blob.
   */
  async exportWav(mode = this.activeMode, onlyChannelId = null) {
    if (!this.buffer) throw new Error('Aucun fichier audio chargé.');
    const len = this.buffer.length;
    const sr = this.buffer.sampleRate;
    const offline = new OfflineAudioContext(2, len, sr);
    const src = offline.createBufferSource();
    src.buffer = this.buffer;

    this._buildGraph(offline, src, offline.destination, mode, onlyChannelId);
    src.start(0);
    const rendered = await offline.startRendering();
    return this._audioBufferToWavBlob(rendered);
  }

  _audioBufferToWavBlob(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const bitDepth = 16;
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    const dataLen = buffer.length * blockAlign;
    const ab = new ArrayBuffer(44 + dataLen);
    const view = new DataView(ab);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataLen, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeStr(36, 'data');
    view.setUint32(40, dataLen, true);

    const channels = [];
    for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));
    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
      for (let c = 0; c < numChannels; c++) {
        let s = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        offset += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }
}

window.StemAudioEngine = StemAudioEngine;

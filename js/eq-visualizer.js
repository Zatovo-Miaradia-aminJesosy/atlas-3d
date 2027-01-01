/**
 * Real-time EQ Curve & FFT Spectrum Visualizer
 */
class EqVisualizer {
  constructor(canvas, engine, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.showEqCurve = options.showEqCurve !== false;
    this.width = 0;
    this.height = 0;
    this.freqs = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      this.freqs[i] = 20 * Math.pow(1000, i / 255);
    }
    this.resize();
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(200, Math.floor(rect.width));
    this.height = Math.max(90, Math.floor(rect.height));
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  freqToX(f) {
    const min = Math.log10(20);
    const max = Math.log10(20000);
    return ((Math.log10(Math.max(20, f)) - min) / (max - min)) * this.width;
  }

  dbToY(db) {
    const minDb = -18;
    const maxDb = 18;
    const norm = (db - minDb) / (maxDb - minDb);
    return this.height - norm * (this.height - 20) - 10;
  }

  draw() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0C111B');
    bg.addColorStop(1, '#080B12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Frequency grid lines
    const gridFreqs = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';

    gridFreqs.forEach((f) => {
      const x = this.freqToX(f);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      const label = f >= 1000 ? `${f / 1000}k` : `${f}`;
      ctx.fillText(label, x + 3, h - 5);
    });

    // Horizontal dB lines
    [-12, -6, 0, 6, 12].forEach((db) => {
      const y = this.dbToY(db);
      ctx.strokeStyle = db === 0 ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    });

    // Live FFT spectrum bars
    if (this.engine.masterAnalyser && this.engine.freqData && this.engine.isPlaying) {
      this.engine.masterAnalyser.getByteFrequencyData(this.engine.freqData);
      const binCount = this.engine.freqData.length;
      const sr = this.engine.ctx ? this.engine.ctx.sampleRate : 44100;
      const specGrad = ctx.createLinearGradient(0, h, 0, 0);
      specGrad.addColorStop(0, 'rgba(99, 102, 241, 0.18)');
      specGrad.addColorStop(0.55, 'rgba(6, 182, 212, 0.42)');
      specGrad.addColorStop(1, 'rgba(16, 185, 129, 0.65)');
      ctx.fillStyle = specGrad;

      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 120; i++) {
        const f = 20 * Math.pow(1000, i / 119);
        const bin = Math.min(binCount - 1, Math.round((f / (sr / 2)) * binCount));
        const val = this.engine.freqData[bin] / 255;
        const x = this.freqToX(f);
        const y = h - val * (h - 14);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    // EQ Frequency Response Curve
    if (this.showEqCurve) {
      const mag = this.engine.getFrequencyResponse(this.freqs);
      ctx.beginPath();
      for (let i = 0; i < this.freqs.length; i++) {
        const db = 20 * Math.log10(Math.max(0.0001, mag[i]));
        const x = this.freqToX(this.freqs[i]);
        const y = this.dbToY(Math.max(-18, Math.min(18, db)));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Subtle glow fill under curve relative to 0 dB
      ctx.lineTo(w, this.dbToY(0));
      ctx.lineTo(0, this.dbToY(0));
      ctx.closePath();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.fill();

      // Mid EQ highlight node
      const mx = this.freqToX(this.engine.eq.midFreq);
      const my = this.dbToY(this.engine.eq.midGain);
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#06B6D4';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }
  }
}

window.EqVisualizer = EqVisualizer;

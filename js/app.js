/**
 * StemLab Studio UI Controller
 */
const DEFAULT_PRESETS = [
  { id: 'flat', name: 'Neutre (Studio Flat)', hpf: 20, lpf: 20000, lowGain: 0, midFreq: 1000, midGain: 0, midQ: 1.0, highGain: 0, notchFreq: 0, notchQ: 4.0, drive: 0 },
  { id: 'vocal-lead', name: 'Voix Lead (1ère Voix)', hpf: 110, lpf: 14500, lowGain: -2.5, midFreq: 2800, midGain: 4.5, midQ: 1.4, highGain: 3.0, notchFreq: 350, notchQ: 2.5, drive: 8 },
  { id: 'vocal-alto', name: '2ème Voix (Alto)', hpf: 180, lpf: 8500, lowGain: -1.5, midFreq: 1150, midGain: 4.0, midQ: 1.6, highGain: 0.5, notchFreq: 3200, notchQ: 2.0, drive: 0 },
  { id: 'vocal-tenor', name: '3ème Voix (Ténor)', hpf: 120, lpf: 6200, lowGain: 1.5, midFreq: 620, midGain: 4.2, midQ: 1.8, highGain: -2.0, notchFreq: 2400, notchQ: 2.0, drive: 4 },
  { id: 'vocal-bass', name: 'Basse Vocale', hpf: 55, lpf: 1800, lowGain: 5.5, midFreq: 240, midGain: 3.0, midQ: 1.5, highGain: -6.0, notchFreq: 0, notchQ: 4.0, drive: 10 },
  { id: 'acoustic-guitar', name: 'Guitare Acoustique', hpf: 90, lpf: 15000, lowGain: -1.0, midFreq: 2400, midGain: 2.8, midQ: 1.3, highGain: 4.0, notchFreq: 220, notchQ: 2.8, drive: 6 },
  { id: 'piano', name: 'Piano de Concert', hpf: 45, lpf: 16500, lowGain: 2.0, midFreq: 1800, midGain: 2.5, midQ: 1.1, highGain: 3.2, notchFreq: 400, notchQ: 2.2, drive: 4 },
  { id: 'drums', name: 'Batterie & Percussions', hpf: 35, lpf: 18000, lowGain: 5.0, midFreq: 380, midGain: -4.0, midQ: 1.6, highGain: 4.5, notchFreq: 0, notchQ: 4.0, drive: 14 },
  { id: 'brass', name: 'Cuivres & Vents', hpf: 140, lpf: 11500, lowGain: -2.0, midFreq: 1600, midGain: 4.0, midQ: 1.2, highGain: 2.0, notchFreq: 0, notchQ: 4.0, drive: 12 },
  { id: 'bass-guitar', name: 'Guitare Basse', hpf: 38, lpf: 2600, lowGain: 6.0, midFreq: 750, midGain: 2.5, midQ: 1.5, highGain: -7.5, notchFreq: 0, notchQ: 4.0, drive: 15 },
  { id: 'radio', name: 'Filtre Radio', hpf: 420, lpf: 3400, lowGain: -6.0, midFreq: 1400, midGain: 5.0, midQ: 1.8, highGain: -8.0, notchFreq: 0, notchQ: 4.0, drive: 24 }
];

document.addEventListener('DOMContentLoaded', () => {
  const icons = window.StemIcons;
  const engine = new window.StemAudioEngine();
  let presets = DEFAULT_PRESETS.slice();
  let activePresetId = 'flat';
  let rafId = null;
  let toastTimer = null;

  // Inject SVG icons into static placeholders
  document.querySelectorAll('[data-icon]').forEach((el) => {
    const key = el.getAttribute('data-icon');
    if (icons[key]) el.innerHTML = icons[key];
  });

  // Load presets.json when hosted
  if (location.protocol === 'https:' || location.hostname === 'localhost') {
    fetch('./assets/presets.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.instruments) && data.instruments.length > 0) {
          presets = data.instruments;
          renderPresets();
        }
      })
      .catch(() => {});
  }

  // Visualizers
  const eqCanvas = document.getElementById('eqCanvas');
  const eqViz = new window.EqVisualizer(eqCanvas, engine, { showEqCurve: true });
  const masterCanvas = document.getElementById('masterSpectrumCanvas');
  const masterViz = new window.EqVisualizer(masterCanvas, engine, { showEqCurve: false });

  window.addEventListener('resize', () => {
    eqViz.resize();
    masterViz.resize();
  });

  // Toast helper
  const toastEl = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  function showToast(message) {
    toastMsg.textContent = message;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 3000);
  }

  // Time formatting
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  // Elements
  const fileInput = document.getElementById('audioFileInput');
  const dropzone = document.getElementById('dropzone');
  const trackNameEl = document.getElementById('trackName');
  const trackRateEl = document.getElementById('trackRate');
  const trackDurEl = document.getElementById('trackDur');
  const btnPlay = document.getElementById('btnPlay');
  const btnStop = document.getElementById('btnStop');
  const btnDemo = document.getElementById('btnDemo');
  const btnExportMix = document.getElementById('btnExportMix');
  const seekBar = document.getElementById('seekBar');
  const timeCurrent = document.getElementById('timeCurrent');
  const timeTotal = document.getElementById('timeTotal');
  const masterVolSlider = document.getElementById('masterVol');
  const masterVolVal = document.getElementById('masterVolVal');
  const isolationSlider = document.getElementById('isolationSlider');
  const isolationVal = document.getElementById('isolationVal');
  const choirSharpness = document.getElementById('choirSharpness');
  const choirSharpnessVal = document.getElementById('choirSharpnessVal');

  // PWA Install Modal
  const installModal = document.getElementById('installModal');
  const btnInstall = document.getElementById('btnInstall');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const pwa = new window.PwaManager((status) => {
    if (status === 'installed') {
      showToast('Application installée sur votre appareil.');
      btnInstall.style.display = 'none';
    } else if (status === 'installable') {
      showToast('Installation Android prête via Chrome.');
    }
  });

  btnInstall.addEventListener('click', async () => {
    const res = await pwa.promptInstall();
    if (!res.triggered) {
      installModal.classList.add('open');
    }
  });
  btnCloseModal.addEventListener('click', () => installModal.classList.remove('open'));
  installModal.addEventListener('click', (e) => {
    if (e.target === installModal) installModal.classList.remove('open');
  });

  // Update track metadata UI
  function applyTrackInfo(info) {
    trackNameEl.textContent = info.name;
    trackRateEl.textContent = `${Math.round(info.sampleRate / 1000)} kHz · ${info.channels}ch`;
    trackDurEl.textContent = fmtTime(info.duration);
    timeTotal.textContent = fmtTime(info.duration);
    seekBar.max = String(info.duration);
    seekBar.value = '0';
    timeCurrent.textContent = '00:00';
    btnPlay.disabled = false;
    btnStop.disabled = false;
    btnExportMix.disabled = false;
    updatePlayBtn();
  }

  function updatePlayBtn() {
    btnPlay.innerHTML = engine.isPlaying
      ? `${icons.pause}<span>Pause</span>`
      : `${icons.play}<span>Lire</span>`;
  }

  engine.onEnded = () => {
    updatePlayBtn();
    seekBar.value = '0';
    timeCurrent.textContent = '00:00';
  };

  // Load File
  async function handleFile(file) {
    if (!file) return;
    try {
      showToast('Décodage du fichier audio...');
      const info = await engine.loadFile(file);
      applyTrackInfo(info);
      showToast(`Piste chargée : ${file.name}`);
    } catch (err) {
      showToast('Format audio non supporté par ce navigateur.');
    }
  }

  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });

  // Load Built-in Demo
  btnDemo.addEventListener('click', () => {
    const info = engine.generateDemoTrack();
    applyTrackInfo(info);
    engine.play();
    updatePlayBtn();
    showToast('Démo polyphonique chargée (4 voix + instruments).');
  });

  // Transport controls
  btnPlay.addEventListener('click', () => {
    if (!engine.buffer) {
      const info = engine.generateDemoTrack();
      applyTrackInfo(info);
    }
    if (engine.isPlaying) engine.pause();
    else engine.play();
    updatePlayBtn();
  });

  btnStop.addEventListener('click', () => {
    engine.stop();
    seekBar.value = '0';
    timeCurrent.textContent = '00:00';
    updatePlayBtn();
  });

  seekBar.addEventListener('input', () => {
    const val = parseFloat(seekBar.value);
    timeCurrent.textContent = fmtTime(val);
    engine.seek(val);
  });

  masterVolSlider.addEventListener('input', () => {
    const v = parseFloat(masterVolSlider.value);
    engine.setMasterVolume(v);
    masterVolVal.textContent = `${Math.round(v * 100)}%`;
  });

  isolationSlider.addEventListener('input', () => {
    const v = parseFloat(isolationSlider.value);
    engine.setIsolation(v);
    isolationVal.textContent = `${Math.round(v * 100)}%`;
  });

  choirSharpness.addEventListener('input', () => {
    const v = parseFloat(choirSharpness.value);
    engine.setIsolation(v);
    isolationSlider.value = String(v);
    isolationVal.textContent = `${Math.round(v * 100)}%`;
    choirSharpnessVal.textContent = `${Math.round(v * 100)}%`;
  });

  // Export Helper
  async function triggerExport(mode, channelId = null, label = 'Mix') {
    if (!engine.buffer) {
      showToast('Chargez un fichier ou la démo avant d’exporter.');
      return;
    }
    try {
      showToast(`Rendu WAV en cours : ${label}...`);
      const blob = await engine.exportWav(mode, channelId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.download = `stemlab-${safeLabel}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Export terminé : stemlab-${safeLabel}.wav`);
    } catch (err) {
      showToast('Erreur lors de l’export WAV.');
    }
  }

  btnExportMix.addEventListener('click', () => {
    triggerExport(engine.activeMode, null, `mix-${engine.activeMode}`);
  });

  // Render Mixer Strips (shared for Stems and 4-Voice Choir)
  function renderMixer(containerId, group) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    const items = Object.values(engine[group]);

    items.forEach((ch) => {
      const strip = document.createElement('div');
      strip.className = `channel-strip${ch.solo ? ' is-solo' : ''}${ch.mute ? ' is-muted' : ''}`;
      strip.dataset.group = group;
      strip.dataset.channelId = ch.id;

      const panLabel = ch.pan === 0 ? 'C' : ch.pan < 0 ? `L${Math.round(Math.abs(ch.pan) * 100)}` : `R${Math.round(ch.pan * 100)}`;

      strip.innerHTML = `
        <div class="channel-head">
          <div class="channel-id">
            <span class="channel-dot" style="background:${ch.color}"></span>
            <div>
              <div class="channel-name">${ch.label}</div>
              <div class="channel-band" id="band-${group}-${ch.id}">${ch.band}</div>
            </div>
          </div>
          <div class="ms-group">
            <button type="button" class="btn-ms${ch.mute ? ' active-mute' : ''}" data-action="mute" title="Couper (Mute)">M</button>
            <button type="button" class="btn-ms${ch.solo ? ' active-solo' : ''}" data-action="solo" title="Isoler (Solo)">S</button>
          </div>
        </div>
        <div class="meter-bar">
          <div class="meter-fill" id="meter-${group}-${ch.id}" style="background:${ch.color}"></div>
        </div>
        <div class="control-row">
          <div class="control-label">
            <span>Volume</span>
            <span class="control-val" id="val-gain-${group}-${ch.id}">${Math.round(ch.gain * 100)}%</span>
          </div>
          <input type="range" min="0" max="1.5" step="0.01" value="${ch.gain}" data-param="gain">
        </div>
        <div class="control-row">
          <div class="control-label">
            <span>Panoramique</span>
            <span class="control-val" id="val-pan-${group}-${ch.id}">${panLabel}</span>
          </div>
          <input type="range" min="-1" max="1" step="0.05" value="${ch.pan}" data-param="pan">
        </div>
        ${group === 'choir' ? `
        <div class="control-row">
          <div class="control-label">
            <span>Fréq. Basse</span>
            <span class="control-val" id="val-low-${ch.id}">${ch.low} Hz</span>
          </div>
          <input type="range" min="45" max="3000" step="10" value="${ch.low}" data-crossover="low">
        </div>
        <div class="control-row">
          <div class="control-label">
            <span>Fréq. Haute</span>
            <span class="control-val" id="val-high-${ch.id}">${ch.high} Hz</span>
          </div>
          <input type="range" min="150" max="10000" step="20" value="${ch.high}" data-crossover="high">
        </div>` : ''}
        <div class="strip-footer">
          <span class="control-val" style="color:var(--text-muted)">${group === 'choir' ? '24 dB/oct' : 'M/S + EQ'}</span>
          <button type="button" class="btn btn-sm" data-action="export">${icons.download}<span>WAV</span></button>
        </div>
      `;

      // Bind controls
      strip.querySelector('[data-action="mute"]').addEventListener('click', () => {
        engine.setChannelParam(group, ch.id, 'mute', !ch.mute);
        renderMixer(containerId, group);
      });
      strip.querySelector('[data-action="solo"]').addEventListener('click', () => {
        engine.setChannelParam(group, ch.id, 'solo', !ch.solo);
        renderMixer(containerId, group);
      });
      strip.querySelector('[data-action="export"]').addEventListener('click', () => {
        triggerExport(group === 'choir' ? 'choir' : 'stems', ch.id, ch.label);
      });
      strip.querySelector('[data-param="gain"]').addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        engine.setChannelParam(group, ch.id, 'gain', v);
        document.getElementById(`val-gain-${group}-${ch.id}`).textContent = `${Math.round(v * 100)}%`;
      });
      strip.querySelector('[data-param="pan"]').addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        engine.setChannelParam(group, ch.id, 'pan', v);
        const lbl = v === 0 ? 'C' : v < 0 ? `L${Math.round(Math.abs(v) * 100)}` : `R${Math.round(v * 100)}`;
        document.getElementById(`val-pan-${group}-${ch.id}`).textContent = lbl;
      });

      if (group === 'choir') {
        const lowInput = strip.querySelector('[data-crossover="low"]');
        const highInput = strip.querySelector('[data-crossover="high"]');
        lowInput.addEventListener('input', () => {
          const lv = Math.min(parseFloat(lowInput.value), ch.high - 40);
          engine.setChoirCrossover(ch.id, lv, ch.high);
          document.getElementById(`val-low-${ch.id}`).textContent = `${Math.round(lv)} Hz`;
          document.getElementById(`band-choir-${ch.id}`).textContent = ch.band;
        });
        highInput.addEventListener('input', () => {
          const hv = Math.max(parseFloat(highInput.value), ch.low + 40);
          engine.setChoirCrossover(ch.id, ch.low, hv);
          document.getElementById(`val-high-${ch.id}`).textContent = `${Math.round(hv)} Hz`;
          document.getElementById(`band-choir-${ch.id}`).textContent = ch.band;
        });
      }

      container.appendChild(strip);
    });
  }

  renderMixer('stemsMixer', 'stems');
  renderMixer('choirMixer', 'choir');

  // Reset Stems / Choir buttons
  document.getElementById('btnResetStems').addEventListener('click', () => {
    Object.values(engine.stems).forEach((c) => { c.gain = 1; c.pan = 0; c.mute = false; c.solo = false; });
    engine._updateChannelGains('stems');
    renderMixer('stemsMixer', 'stems');
    showToast('Console voix & instruments réinitialisée.');
  });

  document.getElementById('btnResetChoir').addEventListener('click', () => {
    const defaults = {
      bass: [65, 230, -0.25],
      tenor: [220, 540, 0.25],
      alto: [500, 1300, -0.3],
      soprano: [1200, 4800, 0]
    };
    Object.values(engine.choir).forEach((c) => {
      c.gain = 1; c.mute = false; c.solo = false;
      const d = defaults[c.id];
      c.low = d[0]; c.high = d[1]; c.pan = d[2];
      c.band = `${d[0]} – ${d[1]} Hz`;
    });
    engine._updateGraphParams();
    engine._updateChannelGains('choir');
    renderMixer('choirMixer', 'choir');
    showToast('Fréquences chorales 4 voix réinitialisées.');
  });

  // EQ Presets & Controls
  const presetStrip = document.getElementById('presetStrip');
  const eqControlMap = [
    { id: 'eqHpf', valId: 'eqHpfVal', key: 'hpf', fmt: (v) => `${Math.round(v)} Hz` },
    { id: 'eqLpf', valId: 'eqLpfVal', key: 'lpf', fmt: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz` },
    { id: 'eqLow', valId: 'eqLowVal', key: 'lowGain', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
    { id: 'eqMidFreq', valId: 'eqMidFreqVal', key: 'midFreq', fmt: (v) => v >= 1000 ? `${(v / 1000).toFixed(2)} kHz` : `${Math.round(v)} Hz` },
    { id: 'eqMidGain', valId: 'eqMidGainVal', key: 'midGain', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
    { id: 'eqMidQ', valId: 'eqMidQVal', key: 'midQ', fmt: (v) => `Q ${v.toFixed(1)}` },
    { id: 'eqHigh', valId: 'eqHighVal', key: 'highGain', fmt: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
    { id: 'eqNotch', valId: 'eqNotchVal', key: 'notchFreq', fmt: (v) => v <= 25 ? 'Désactivé' : `${Math.round(v)} Hz` },
    { id: 'eqDrive', valId: 'eqDriveVal', key: 'drive', fmt: (v) => `${Math.round(v)}%` }
  ];

  function syncEqSliders() {
    eqControlMap.forEach((m) => {
      const input = document.getElementById(m.id);
      const valEl = document.getElementById(m.valId);
      if (input) input.value = String(engine.eq[m.key]);
      if (valEl) valEl.textContent = m.fmt(engine.eq[m.key]);
    });
  }

  function renderPresets() {
    presetStrip.innerHTML = '';
    presets.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-chip${p.id === activePresetId ? ' active' : ''}`;
      btn.textContent = p.name;
      btn.addEventListener('click', () => {
        activePresetId = p.id;
        engine.applyPreset(p);
        syncEqSliders();
        renderPresets();
        showToast(`Filtre appliqué : ${p.name}`);
      });
      presetStrip.appendChild(btn);
    });
  }

  eqControlMap.forEach((m) => {
    const input = document.getElementById(m.id);
    if (!input) return;
    input.addEventListener('input', () => {
      const val = parseFloat(input.value);
      engine.setEqParam(m.key, val);
      document.getElementById(m.valId).textContent = m.fmt(val);
      activePresetId = '';
      renderPresets();
    });
  });

  document.getElementById('btnResetEq').addEventListener('click', () => {
    const flat = presets[0] || DEFAULT_PRESETS[0];
    activePresetId = 'flat';
    engine.applyPreset(flat);
    syncEqSliders();
    renderPresets();
    showToast('Égaliseur remis à zéro.');
  });

  renderPresets();
  syncEqSliders();

  // Mode Tabs
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      tabPanels.forEach((p) => p.classList.toggle('active', p.id === `panel-${mode}`));
      engine.setMode(mode);
      setTimeout(() => {
        eqViz.resize();
        masterViz.resize();
      }, 20);
    });
  });

  // Animation loop: meters, timeline, spectrum & EQ curve
  function tick() {
    if (engine.isPlaying && engine.buffer) {
      const cur = engine.getCurrentTime();
      seekBar.value = String(cur);
      timeCurrent.textContent = fmtTime(cur);
    }

    // Update active channel peak meters
    const activeGroup = engine.activeMode === 'choir' ? 'choir' : 'stems';
    Object.keys(engine[activeGroup]).forEach((id) => {
      const el = document.getElementById(`meter-${activeGroup}-${id}`);
      if (el) {
        const lvl = engine.isPlaying ? engine.getChannelLevel(id) : 0;
        el.style.width = `${Math.round(lvl * 100)}%`;
      }
    });

    eqViz.draw();
    masterViz.draw();
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);
});

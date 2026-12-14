```react
import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';

class StudioErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error && error.message ? error.message : 'حدث خطأ غير متوقع في عرض المشهد ثلاثي الأبعاد.',
    };
  }

  componentDidCatch(error, info) {
    console.error('StudioErrorBoundary caught an error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen w-full bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center"
        >
          <div className="max-w-md w-full rounded-2xl bg-slate-900/90 border border-rose-500/40 p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-rose-300 mb-2">تعذر تشغيل المحاكاة ثلاثية الأبعاد</h2>
            <p className="text-sm text-slate-300 mb-5">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
            >
              إعادة محاولة التشغيل
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

class LabAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.humOsc = null;
    this.humGain = null;
    this.lastTickTime = 0;
    this.lastSwitchTime = 0;
    this.activeVoices = 0;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted && this.humGain && this.ctx) {
      this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  playSwitch(closed) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      if (now - this.lastSwitchTime < 0.09 || this.activeVoices >= 6) return;
      this.lastSwitchTime = now;
      this.activeVoices += 1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(closed ? 220 : 340, now);
      osc.frequency.exponentialRampToValueAtTime(closed ? 75 : 130, now + 0.075);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      };
      osc.start(now);
      osc.stop(now + 0.085);
    } catch (_) {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }
  }

  playTick(pitch = 520) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Throttle ticks so rapid pointer/slider movement never stacks overlapping sounds
      if (now - this.lastTickTime < 0.075 || this.activeVoices >= 5) return;
      this.lastTickTime = now;
      this.activeVoices += 1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.03);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      };
      osc.start(now);
      osc.stop(now + 0.04);
    } catch (_) {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }
  }

  playCoreSlide(inserted) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(inserted ? 110 : 175, now);
      osc.frequency.linearRampToValueAtTime(inserted ? 165 : 95, now + 0.18);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch (_) {}
  }

  updateEmfHum(emfValue) {
    if (this.muted) {
      if (this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
      return;
    }
    const magnitude = Math.min(1, Math.abs(emfValue) / 12);
    if (magnitude < 0.04) {
      if (this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (!this.humOsc || !this.humGain) {
        this.humOsc = ctx.createOscillator();
        this.humGain = ctx.createGain();
        this.humOsc.type = 'sine';
        this.humOsc.frequency.value = 120;
        this.humGain.gain.value = 0;
        this.humOsc.connect(this.humGain);
        this.humGain.connect(ctx.destination);
        this.humOsc.start();
      }
      const now = ctx.currentTime;
      this.humOsc.frequency.setTargetAtTime(110 + magnitude * 140, now, 0.06);
      this.humGain.gain.setTargetAtTime(magnitude * 0.055, now, 0.06);
    } catch (_) {}
  }

  dispose() {
    try {
      if (this.humOsc) {
        this.humOsc.stop();
        this.humOsc.disconnect();
      }
      if (this.ctx) {
        this.ctx.close();
      }
    } catch (_) {}
  }
}
function computePhysicsSnapshot({ switchClosed, distance, rheostat, ironCore, primaryTurns = 11, secondaryTurns = 11 }) {
  const currentRatio = switchClosed ? Math.max(0.08, rheostat / 100) : 0;
  const normalizedDist = Math.max(0.18, Math.min(1.0, distance));
  const coreMultiplier = ironCore ? 2.15 : 1.0;
  const coupling = Math.pow(1.0 - (normalizedDist - 0.18) * 0.78, 1.35);
  const turnsRatioFactor = (primaryTurns / 11) * (0.45 + 0.55 * (secondaryTurns / 11));
  const mutualM = 0.045 * coupling * coreMultiplier * turnsRatioFactor;
  const fluxStrength = currentRatio * coupling * coreMultiplier * (primaryTurns / 11);
  return {
    currentRatio,
    mutualM,
    fluxStrength,
  };
}

function createArrowTexture(fillColor, strokeColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.save();
  ctx.translate(64, 64);
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.lineTo(34, -4);
  ctx.lineTo(14, -4);
  ctx.lineTo(14, 44);
  ctx.lineTo(-14, 44);
  ctx.lineTo(-14, -4);
  ctx.lineTo(-34, -4);
  ctx.closePath();

  ctx.fillStyle = fillColor;
  ctx.shadowColor = fillColor;
  ctx.shadowBlur = 14;
  ctx.fill();

  ctx.lineWidth = 5;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPoleBadgeTexture(letter, bgColor, borderColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 160, 160);

  ctx.beginPath();
  ctx.arc(80, 80, 62, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.lineWidth = 8;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 82px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 80, 85);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTerminalSignTexture(symbolText, bgHex, borderHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 74px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbolText, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGalvanometerDialTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 256, 232, 0, Math.PI * 2);
  ctx.stroke();

  const cx = 256;
  const cy = 345;
  const radius = 175;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.stroke();

  for (let i = -5; i <= 5; i++) {
    const angle = -Math.PI / 2 + (i / 5) * (Math.PI * 0.32);
    const innerR = i === 0 ? radius - 22 : radius - 14;
    const outerR = radius + 6;
    const x1 = cx + Math.cos(angle) * innerR;
    const y1 = cy + Math.sin(angle) * innerR;
    const x2 = cx + Math.cos(angle) * outerR;
    const y2 = cy + Math.sin(angle) * outerR;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = i === 0 ? '#dc2626' : '#1e293b';
    ctx.lineWidth = i === 0 ? 5 : 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('0', cx, cy - radius - 28);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('G', cx, cy + 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLabFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d6c7b2';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(120, 98, 72, 0.22)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChalkboardTexture({
  emf2Value,
  fluxLabel,
  emfBadgeLabel,
  emfMode,
  actionText,
  primaryTurnsCount,
  secondaryTurnsCount,
  isSelfInductanceMode = false,
  switchClosed = true,
  flashIntensity = 0,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');

  // Chalkboard surface gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, '#17332a');
  grad.addColorStop(1, '#10241d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1600, 768);

  // Subtle chalk dust texture speckles
  for (let i = 0; i < 420; i++) {
    const rx = ((i * 197) % 1540) + 30;
    const ry = ((i * 313) % 700) + 34;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(253,224,71,0.025)';
    ctx.fillRect(rx, ry, 3, 2);
  }

  // Wooden chalkboard frame
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, 1576, 744);

  ctx.strokeStyle = '#926239';
  ctx.lineWidth = 5;
  ctx.strokeRect(30, 30, 1540, 708);

  // Top header bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(54, 52, 1492, 76);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    isSelfInductanceMode
      ? 'سبورة الحث الذاتي — العلاقة البيانية (I - t) عند الغلق والفتح'
      : 'سبورة الحث المتبادل — متابعة فورية للتجربة',
    1516,
    102
  );

  const formattedEmf = emf2Value >= 0 ? `+${emf2Value.toFixed(2)} V` : `${emf2Value.toFixed(2)} V`;
  ctx.fillStyle = emf2Value < -0.15 ? '#fda4af' : emf2Value > 0.15 ? '#6ee7b7' : '#fef08a';
  ctx.font = 'bold 36px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    isSelfInductanceMode ? `emf_self = ${formattedEmf}` : `emf₂ = ${formattedEmf}`,
    86,
    102
  );

  if (isSelfInductanceMode) {
    // Status banner across top of self-inductance graph
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(54, 142, 1492, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(fluxLabel || '', 1516, 179);

    // Helper to draw a single centered I-t plot card for the active switch action
    const drawSingleCurrentTimePlot = ({
      titleText,
      subText,
      accentColor,
      curveType, // 'close' | 'open'
    }) => {
      const boxX = 110;
      const boxY = 212;
      const boxW = 1380;
      const boxH = 454;

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      ctx.fillRect(boxX, boxY, boxW, boxH);

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      ctx.fillStyle = accentColor;
      ctx.font = 'bold 30px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(titleText, boxX + boxW - 32, boxY + 46);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 23px Arial, sans-serif';
      ctx.fillText(subText, boxX + boxW - 32, boxY + 80);

      const plotLeft = boxX + 135;
      const plotRight = boxX + boxW - 75;
      const plotTop = boxY + 114;
      const plotBottom = boxY + boxH - 54;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      for (let g = 1; g <= 3; g++) {
        const gy = plotTop + ((plotBottom - plotTop) * g) / 4;
        ctx.beginPath();
        ctx.moveTo(plotLeft, gy);
        ctx.lineTo(plotRight, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(plotLeft, plotTop - 14);
      ctx.lineTo(plotLeft, plotBottom);
      ctx.lineTo(plotRight + 18, plotBottom);
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 28px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('I', plotLeft - 32, plotTop + 8);

      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 27px Arial, sans-serif';
      ctx.fillText('t', plotRight + 10, plotBottom + 34);

      const spanX = plotRight - plotLeft;
      const spanY = plotBottom - (plotTop + 16);
      const baseCurveY = plotTop + 16;

      if (curveType === 'close') {
        ctx.save();
        ctx.setLineDash([9, 9]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(plotLeft, baseCurveY);
        ctx.lineTo(plotRight, baseCurveY);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        const steps = 70;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const growth = 1 - Math.exp(-u * 4.2);
          const px = plotLeft + u * spanX;
          const py = plotBottom - growth * spanY;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 22px Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('نمو تدريجي (زمن أكبر)', plotLeft + 24, baseCurveY + 30);
      } else {
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        const steps = 70;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const decay = Math.exp(-u * 7.5);
          const px = plotLeft + u * spanX;
          const py = plotBottom - decay * spanY;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        ctx.fillStyle = flashIntensity > 0.12 ? '#fef08a' : '#fda4af';
        ctx.font = 'bold 22px Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('انهيار سريع جداً (Δt صغير)', plotRight - 14, baseCurveY + 28);
      }

      ctx.restore();
    };

    if (switchClosed) {
      drawSingleCurrentTimePlot({
        titleText: 'العلاقة البيانية (I - t) عند غلق الدائرة — نمو التيار',
        subText: 'تتولد EMF ذاتية عكسية تقاوم نمو التيار فيزداد تدريجياً',
        accentColor: '#34d399',
        curveType: 'close',
      });
    } else {
      drawSingleCurrentTimePlot({
        titleText: 'العلاقة البيانية (I - t) عند فتح الدائرة — انهيار التيار',
        subText: 'تتولد EMF ذاتية طردية كبيرة نتيجة الانهيار السريع للفيض',
        accentColor: '#fb7185',
        curveType: 'open',
      });
    }
  } else {
    // 1. Flux & Bulb State line
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('حالة الفيض والمصباح:', 1516, 195);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.fillText(fluxLabel || '', 1516, 245);

    // 2. EMF Type & Polarity banner on board
    ctx.fillStyle =
      emfMode === 'reverse' ? 'rgba(244, 63, 94, 0.2)' : 'rgba(16, 185, 129, 0.2)';
    ctx.fillRect(54, 282, 1492, 86);
    ctx.strokeStyle =
      emfMode === 'reverse' ? 'rgba(251, 113, 133, 0.55)' : 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(54, 282, 1492, 86);

    ctx.fillStyle = emfMode === 'reverse' ? '#fecdd3' : '#a7f3d0';
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(emfBadgeLabel || '', 800, 336);

    // 3. Action / Turns change line
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 33px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(actionText || '', 1516, 442);

    // 4. Primary & Secondary Turns live readout on board
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fillRect(54, 492, 725, 175);
    ctx.fillRect(821, 492, 725, 175);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('عدد لفات الملف الابتدائي (N₁)', 1183, 550);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.fillText(`${primaryTurnsCount} لفة`, 1183, 625);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('عدد لفات الملف الثانوي (N₂)', 416, 550);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.fillText(`${secondaryTurnsCount} لفة`, 416, 625);
  }

  // Chalk ledge at bottom of board
  ctx.fillStyle = '#7c4d25';
  ctx.fillRect(24, 738, 1552, 24);

  // Subtle signature in the bottom-right corner of the chalkboard
  ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
  ctx.font = 'bold 25px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('تصميم عمرو علي', 1516, 712);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeSceneResources(scene) {
  if (!scene) return;
  scene.traverse((obj) => {
   

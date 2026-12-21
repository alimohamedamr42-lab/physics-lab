import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { createDynamoRig, createDynamoBoardTexture, DYNAMO_QUESTIONS } from './dynamo';

/**
 * Error boundary wrapping the 3D simulation studio so runtime or WebGL
 * issues can be surfaced cleanly with a recovery action.
 */
class StudioErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage:
        error && error.message
          ? error.message
          : 'حدث خطأ غير متوقع في عرض المشهد ثلاثي الأبعاد.',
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
            <h2 className="text-xl font-bold text-rose-300 mb-2">
              تعذر تشغيل المحاكاة ثلاثية الأبعاد
            </h2>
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

/**
 * Web Audio synthesizer providing subtle switch clicks, slider detents,
 * iron core sliding sounds, and induced EMF hum feedback.
 */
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

/**
 * Computes current ratio, mutual inductance coupling, and magnetic flux strength
 * for the primary-secondary coil system.
 */
function computePhysicsSnapshot({
  switchClosed,
  distance,
  rheostat,
  ironCore,
  primaryTurns = 11,
  secondaryTurns = 11,
}) {
  const currentRatio = switchClosed ? Math.max(0.08, (100 - rheostat * 0.75) / 100) : 0;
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

/**
 * Computes solenoid self-inductance in Henries using L = (mu * N^2 * A) / l.
 */
function computeSelfInductanceHenrys({ turnsN, lengthCm, areaCm2, ironCore }) {
  const mu = ironCore ? 2.5e-3 : 4 * Math.PI * 1e-7;
  const nVal = Math.max(10, Math.min(100, Number(turnsN) || 11));
  const lMeters = Math.max(0.05, Math.min(0.6, (Number(lengthCm) || 15) / 100));
  const aSqMeters = Math.max(0.0005, Math.min(0.0025, (Number(areaCm2) || 12) / 10000));
  return (mu * nVal * nVal * aSqMeters) / lMeters;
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

/**
 * Renders the 3D wall chalkboard texture dynamically for mutual inductance,
 * self-inductance (I-t graphs & fluorescent flash), and L factors (N, l, A, mu).
 */
function createChalkboardTexture({
  emf2Value,
  selfInductanceH = 0,
  fluxLabel,
  emfBadgeLabel,
  emfMode,
  actionText,
  primaryTurnsCount,
  secondaryTurnsCount,
  isSelfInductanceMode = false,
  isSelfFactorMode = false,
  activeSelfFactor = 'N',
  selfTurnsN = 40,
  selfLengthCm = 15,
  selfAreaCm2 = 12,
  ironCore = false,
  switchClosed = true,
  flashIntensity = 0,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, '#17332a');
  grad.addColorStop(1, '#10241d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1600, 768);

  for (let i = 0; i < 420; i++) {
    const rx = ((i * 197) % 1540) + 30;
    const ry = ((i * 313) % 700) + 34;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(253,224,71,0.025)';
    ctx.fillRect(rx, ry, 3, 2);
  }

  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, 1576, 744);

  ctx.strokeStyle = '#926239';
  ctx.lineWidth = 5;
  ctx.strokeRect(30, 30, 1540, 708);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(54, 52, 1492, 76);

  if (isSelfFactorMode) {
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('العوامل المؤثرة على معامل الحث الذاتي (L)', 1516, 102);

    const formattedFactorL =
      selfInductanceH >= 0.001
        ? `${selfInductanceH.toFixed(5)} H`
        : `${selfInductanceH.toExponential(3)} H`;

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`L = ${formattedFactorL}   |   L = (μ · N² · A) / l`, 76, 102);

    const factorConfigs = {
      N: {
        title: 'العلاقة البيانية بين معامل الحث الذاتي (L) ومربع عدد اللفات (N²)',
        sub: `علاقة طردية خطية: L ∝ N²  (القيمة الحالية: N = ${selfTurnsN} لفة)`,
        xAxisLabel: 'N²',
        color: '#38bdf8',
        normVal: (selfTurnsN - 10) / 90,
        curveType: 'linear',
      },
      A: {
        title: 'العلاقة البيانية بين معامل الحث الذاتي (L) ومساحة وجه الملف (A)',
        sub: `علاقة طردية خطية: L ∝ A  (القيمة الحالية: A = ${selfAreaCm2} سم²)`,
        xAxisLabel: 'A (سم²)',
        color: '#34d399',
        normVal: (selfAreaCm2 - 5) / 20,
        curveType: 'linear',
      },
      l: {
        title: 'العلاقة البيانية بين معامل الحث الذاتي (L) وطول الملف (l)',
        sub: `علاقة عكسية: L ∝ 1 / l  (القيمة الحالية: l = ${selfLengthCm} سم)`,
        xAxisLabel: 'l (سم)',
        color: '#fb7185',
        normVal: (selfLengthCm - 5) / 55,
        curveType: 'inverse',
      },
      mu: {
        title: 'تأثير معامل النفاذية المغناطيسية للوسط (μ) على معامل الحث الذاتي (L)',
        sub: ironCore
          ? 'الوسط الحالي: قلب من الحديد المطاوع (نفاذية عالية μ ← L كبيرة جداً)'
          : 'الوسط الحالي: الهواء (نفاذية صغيرة μ₀ ← L صغيرة)',
        xAxisLabel: 'الوسط (μ)',
        color: '#facc15',
        normVal: ironCore ? 1 : 0,
        curveType: 'bar',
      },
    };

    const g = factorConfigs[activeSelfFactor] || factorConfigs.N;
    const gx = 210;
    const gy = 152;
    const gw = 1180;
    const gh = 435;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = g.color;
    ctx.lineWidth = 3;
    ctx.strokeRect(gx, gy, gw, gh);

    ctx.fillStyle = g.color;
    ctx.font = 'bold 31px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.title, gx + gw * 0.5, gy + 44);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(g.sub, gx + gw * 0.5, gy + 82);

    const ox = gx + 145;
    const oy = gy + gh - 56;
    const topY = gy + 114;
    const endX = gx + gw - 110;
    const spanX = endX - ox - 30;
    const spanY = oy - topY - 20;

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(ox, topY);
    ctx.lineTo(ox, oy);
    ctx.lineTo(endX, oy);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('L (H)', ox - 52, topY + 14);
    ctx.fillText(g.xAxisLabel, endX + 46, oy + 8);

    if (g.curveType === 'bar') {
      const airH = spanY * 0.24;
      const ironH = spanY * 0.92;
      const barW = 175;

      ctx.fillStyle = !ironCore ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(ox + 160, oy - airH, barW, airH);

      ctx.fillStyle = ironCore ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(ox + 510, oy - ironH, barW, ironH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.fillText('الهواء (μ₀)', ox + 160 + barW * 0.5, oy + 34);
      ctx.fillText('قلب الحديد المطاوع (μ)', ox + 510 + barW * 0.5, oy + 34);
    } else {
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i <= 50; i++) {
        const u = i / 50;
        const px = ox + u * spanX;
        const yNorm =
          g.curveType === 'linear' ? 0.08 + u * 0.88 : 0.95 / (1 + u * 3.8);
        const py = oy - yNorm * spanY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const uCur = Math.max(0, Math.min(1, g.normVal));
      const dotX = ox + uCur * spanX;
      const dotYNorm =
        g.curveType === 'linear' ? 0.08 + uCur * 0.88 : 0.95 / (1 + uCur * 3.8);
      const dotY = oy - dotYNorm * spanY;

      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ox, dotY);
      ctx.lineTo(dotX, dotY);
      ctx.lineTo(dotX, oy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(70, 604, 1460, 74);
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 25px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `N = ${selfTurnsN} لفة  |  l = ${selfLengthCm} سم  |  A = ${selfAreaCm2} سم²  |  μ: ${
        ironCore ? 'قلب حديد مطاوع' : 'هواء'
      }`,
      800,
      650
    );

    ctx.fillStyle = '#7c4d25';
    ctx.fillRect(24, 738, 1552, 24);

    ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
    ctx.font = 'bold 25px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('تصميم عمرو علي', 1516, 712);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    isSelfInductanceMode
      ? 'سبورة الحث الذاتي — العلاقة البيانية (I - t)'
      : 'سبورة الحث المتبادل — متابعة فورية للتجربة',
    1516,
    102
  );

  const formattedEmf = emf2Value >= 0 ? `+${emf2Value.toFixed(2)} V` : `${emf2Value.toFixed(2)} V`;
  const formattedL =
    selfInductanceH >= 0.01
      ? `${selfInductanceH.toFixed(4)} H`
      : `${selfInductanceH.toExponential(2)} H`;

  ctx.fillStyle = emf2Value < -0.15 ? '#fda4af' : emf2Value > 0.15 ? '#6ee7b7' : '#fef08a';
  ctx.font = 'bold 32px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    isSelfInductanceMode
      ? `emf_self = ${formattedEmf}  |  L = ${formattedL}`
      : `emf₂ = ${formattedEmf}`,
    76,
    102
  );

  if (isSelfInductanceMode) {
    const isClosingPlot = Boolean(switchClosed);
    const plotBoxX = 250;
    const plotBoxY = 152;
    const plotBoxW = 1100;
    const plotBoxH = 445;

    ctx.fillStyle = isClosingPlot ? 'rgba(16, 185, 129, 0.08)' : 'rgba(244, 63, 94, 0.08)';
    ctx.fillRect(plotBoxX, plotBoxY, plotBoxW, plotBoxH);
    ctx.strokeStyle = isClosingPlot ? 'rgba(52, 211, 153, 0.5)' : 'rgba(251, 113, 133, 0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(plotBoxX, plotBoxY, plotBoxW, plotBoxH);

    ctx.fillStyle = isClosingPlot ? '#6ee7b7' : '#fda4af';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isClosingPlot
        ? 'رسمة غلق الدائرة: نمو تدريجي للتيار (I - t)'
        : flashIntensity > 0.12
        ? 'رسمة فتح الدائرة: انهيار سريع للتيار (I - t) — وميض الفلورسنت!'
        : 'رسمة فتح الدائرة: انهيار سريع للتيار (I - t)',
      plotBoxX + plotBoxW * 0.5,
      plotBoxY + 42
    );

    const originX = plotBoxX + 125;
    const originY = plotBoxY + plotBoxH - 72;
    const axisTopY = plotBoxY + 86;
    const axisEndX = plotBoxX + plotBoxW - 80;

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(originX, axisTopY);
    ctx.lineTo(originX, originY);
    ctx.lineTo(axisEndX, originY);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('I', originX - 28, axisTopY + 14);
    ctx.fillText('t', axisEndX + 20, originY + 8);

    const curveSpanX = axisEndX - originX - 55;
    const maxRiseY = originY - axisTopY - 38;

    ctx.strokeStyle = isClosingPlot ? '#34d399' : '#fb7185';
    ctx.lineWidth = 5.5;
    ctx.beginPath();

    if (isClosingPlot) {
      for (let step = 0; step <= 60; step++) {
        const u = step / 60;
        const px = originX + u * curveSpanX;
        const growth = 1 - Math.exp(-3.4 * u);
        const py = originY - growth * maxRiseY;
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(originX, originY - maxRiseY);
      ctx.lineTo(originX + curveSpanX, originY - maxRiseY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('نمو بطيء بسبب EMF عكسية تقاوم الزيادة', axisEndX - 10, axisTopY + 34);
    } else {
      const dropStartX = originX + curveSpanX * 0.22;
      const dropEndX = originX + curveSpanX * 0.42;
      const startI = originY - maxRiseY * 0.92;

      ctx.moveTo(originX, startI);
      ctx.lineTo(dropStartX, startI);
      ctx.bezierCurveTo(
        dropStartX + (dropEndX - dropStartX) * 0.25,
        startI + maxRiseY * 0.55,
        dropStartX + (dropEndX - dropStartX) * 0.55,
        originY - 6,
        dropEndX,
        originY
      );
      ctx.lineTo(originX + curveSpanX, originY);
      ctx.stroke();

      ctx.fillStyle = '#fecdd3';
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('انهيار سريع في زمن صغير (Δt) ← EMF طردية كبيرة', axisEndX - 10, axisTopY + 34);
    }

    ctx.fillStyle = '#7c4d25';
    ctx.fillRect(24, 738, 1552, 24);

    ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
    ctx.font = 'bold 25px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('تصميم عمرو علي', 1516, 712);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('حالة الفيض والمصباح:', 1516, 195);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(fluxLabel || '', 1516, 245, 1430);

  ctx.fillStyle =
    emfMode === 'reverse' ? 'rgba(244, 63, 94, 0.2)' : 'rgba(16, 185, 129, 0.2)';
  ctx.fillRect(54, 282, 1492, 86);
  ctx.strokeStyle =
    emfMode === 'reverse' ? 'rgba(251, 113, 133, 0.55)' : 'rgba(52, 211, 153, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 282, 1492, 86);

  ctx.fillStyle = emfMode === 'reverse' ? '#fecdd3' : '#a7f3d0';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(emfBadgeLabel || '', 800, 336, 1430);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 31px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(actionText || '', 1516, 442, 1430);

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
  ctx.fillText('عدد لفات الملف الثانوي (N₂)', 416, 550);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.fillText(`${secondaryTurnsCount} لفة`, 416, 625);

  ctx.fillStyle = '#7c4d25';
  ctx.fillRect(24, 738, 1552, 24);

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
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((mat) => {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      });
    }
  });
}

function MutualInductanceStudioInner() {
  const containerRef = useRef(null);
  const audioRef = useRef(null);

  const [experimentMode, setExperimentMode] = useState('mutual');
  const [switchClosed, setSwitchClosed] = useState(true);
  const [distance, setDistance] = useState(0.42);
  const [rheostat, setRheostat] = useState(55);
  const [ironCore, setIronCore] = useState(false);
  const [muted, setMuted] = useState(false);
  const [activeTouchTarget, setActiveTouchTarget] = useState(null);
  const [secondaryLoad, setSecondaryLoad] = useState('galvanometer');
  const [primaryTurns, setPrimaryTurns] = useState(11);
  const [secondaryTurns, setSecondaryTurns] = useState(11);
  const [selfTurnsN, setSelfTurnsN] = useState(40);
  const [selfLengthCm, setSelfLengthCm] = useState(15);
  const [selfAreaCm2, setSelfAreaCm2] = useState(12);
  const [dynamoFreq, setDynamoFreq] = useState(1.2);
  const [dynamoTurns, setDynamoTurns] = useState(100);
  const [dynamoRectified, setDynamoRectified] = useState(false);
  const [dynamoPaused, setDynamoPaused] = useState(false);
  
  const [showPredictModal, setShowPredictModal] = useState(true);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(null);
  const [answerChecked, setAnswerChecked] = useState(false);

  const simRef = useRef({
    experimentMode: 'mutual',
    activeSelfFactor: 'N',
    switchClosed: true,
    distance: 0.42,
    rheostat: 55,
    ironCore: false,
    secondaryLoad: 'galvanometer',
    primaryTurns: 11,
    secondaryTurns: 11,
    selfTurnsN: 40,
    selfLengthCm: 15,
    selfAreaCm2: 12,
    latchedSecondarySign: 'opposite',
    latchedAction:
      'حالة البداية: غلق الدائرة الابتدائية وتولّد EMF عكسية تقاوم نمو الفيض',
    batteryArrowUp: true,
    smoothedEmf: 0,
    selfEmf: 0,
    fluorescentFlash: 0,
    inducedDeltaGlow: 0,
    bulbGlow: 0.48,
    galvoAngle: 0,
    lastTickRheostat: 55,
        dynamoFreq: 1.2,
    dynamoTurns: 100,
    dynamoRectified: false,
    dynamoPaused: false,
    dynamoAngle: 0,
    
  });

  const predictQuestions = [
        ...DYNAMO_QUESTIONS,
    
    {
      id: 'rheostat-up',
      title: 'توقع قبل التجربة — الريوستات',
      question:
        'لو قمنا بزيادة قيمة الريوستات (تقليل التيار الابتدائي تدريجياً)، فما نوع الـ EMF المستحثة المتولدة في الملف الثانوي لحظياً؟',
      options: [
        'EMF طردية تقاوم نقصان الفيض المغناطيسي',
        'EMF عكسية تقاوم زيادة الفيض المغناطيسي',
        'لا تتولد أي EMF مستحثة إطلاقاً',
      ],
      correctIndex: 0,
      hint: 'زيادة مقاومة الريوستات تقلل التيار وتنقص الفيض، فيقاوم الملف الثانوي هذا النقصان بـ EMF طردية.',
    },
    {
      id: 'distance-closer',
      title: 'توقع قبل التجربة — تقريب الملفين',
      question:
        'قبل أن تقرّب الملف الثانوي من الملف الابتدائي (تقليل المسافة)، ما الذي تتوقع حدوثه للفيض والـ EMF المتولدة؟',
      options: [
        'يقل الفيض وتتولد EMF طردية',
        'يزداد الفيض المخترق وتتولد EMF عكسية تقاوم التقريب',
        'تبقى الـ EMF صفراً مهما تغيرت المسافة',
      ],
      correctIndex: 1,
      hint: 'تقريب الملفين يزيد عدد خطوط الفيض المخترقة للملف الثانوي، فتتولد EMF عكسية تقاوم هذه الزيادة.',
    },
    {
      id: 'distance-farther',
      title: 'توقع قبل التجربة — إبعاد الملفين',
      question:
        'لو أبعدنا الملف الثانوي عن الملف الابتدائي (زيادة المسافة)، فما نوع الـ EMF المستحثة التي ستظهر؟',
      options: [
        'EMF عكسية تقاوم زيادة الفيض',
        'EMF طردية تقاوم نقصان الفيض المخترق',
        'ينعكس اتجاه تيار البطارية الثابت إلى الأبد',
      ],
      correctIndex: 1,
      hint: 'إبعاد الملف الثانوي يقلل الفيض المخترق له، فتتولد EMF طردية تحاول تعويض النقص.',
    },
    {
      id: 'iron-core',
      title: 'توقع قبل التجربة — قلب الحديد المطاوع',
      question:
        'عند إدخال قلب من الحديد المطاوع داخل الملفين والتيار مغلق، ما الذي يحدث لتركيز الفيض والـ EMF العكسية؟',
      options: [
        'يضعف الفيض وتقل الـ EMF',
        'تزداد النفاذية المغناطيسية ويزداد الفيض فتتولد EMF عكسية أوضح',
        'يتوقف التيار الابتدائي تماماً',
      ],
      correctIndex: 1,
      hint: 'الحديد المطاوع يمتلك نفاذية مغناطيسية عالية تزيد كثافة الفيض المتبادل.',
    },
    {
      id: 'bulb-same-direction',
      title: 'توقع قبل التجربة — المصباح والبطارية (زيادة الإضاءة)',
      question:
        'عند تركيب وحدة المصباح والبطارية الصغيرة مكان الجلفانومتر، متى تزداد إضاءة المصباح لحظياً؟',
      options: [
        'عندما يكون اتجاه التيار المستحث (الأسهم الصفراء) في نفس اتجاه تيار البطارية (الأسهم الزرقاء)',
        'عندما يكون اتجاه التيار المستحث عكس اتجاه تيار البطارية تماماً',
        'إضاءة المصباح لا تتغير لحظياً أبداً حتى لو تغير الفيض',
      ],
      correctIndex: 0,
      hint: 'توافق اتجاه التيار المستحث مع اتجاه تيار البطارية الصغيرة يجمع التيارين لحظياً فتزداد إضاءة المصباح.',
    },
    {
      id: 'bulb-opposite-direction',
      title: 'توقع قبل التجربة — المصباح والبطارية (نقصان الإضاءة)',
      question:
        'في وضع المصباح والبطارية الصغيرة، متى تقل إضاءة المصباح لحظياً عن إضاءتها المتوسطة الثابتة؟',
      options: [
        'عندما يكون التيار المستحث في نفس اتجاه تيار البطارية',
        'عندما يعاكس التيار المستحث (الأسهم الصفراء) اتجاه تيار البطارية (الأسهم الزرقاء) لحظياً',
        'عندما نفصل البطارية الصغيرة نهائياً عن الدائرة',
      ],
      correctIndex: 1,
      hint: 'معاكسة التيار المستحث لتيار البطارية الصغيرة تضعف المحصلة لحظياً فتقل إضاءة المصباح ثم تعود للمتوسط.',
    },
    {
      id: 'bulb-open-switch-brightness',
      title: 'توقع قبل التجربة — المصباح عند فتح المفتاح',
      question:
        'إذا كان المصباح مضاءً بإضاءة متوسطة ثابتة ثم فتحنا مفتاح الدائرة الابتدائية (انهيار الفيض)، فماذا تتوقع لإضاءة المصباح لحظياً؟',
      options: [
        'تقل إضاءة المصباح لحظياً',
        'تزداد إضاءة المصباح لحظياً لأن التيار المستحث يتوافق مع تيار البطارية في هذا الوضع',
        'ينطفئ المصباح تماماً ولا يعود للعمل',
      ],
      correctIndex: 1,
      hint: 'انهيار الفيض عند فتح المفتاح يولّد تياراً مستحثاً يتوافق مع الأسهم الزرقاء في المحاكاة فتزداد الإضاءة لحظياً.',
    },
    {
      id: 'self-inductance-fluorescent',
      title: 'توقع قبل التجربة — الحث الذاتي ومصباح الفلورسنت',
      question:
        'في تجربة الحث الذاتي عند توصيل مصباح فلورسنت (نيون يحتاج 180V) على التوازي مع ملف ابتدائي ذي عدد لفات كبير وبطارية 6V، متى يومض المصباح؟',
      options: [
        'لحظة غلق المفتاح فقط لأن EMF العكسية تكون أكبر من 180V',
        'لحظة فتح المفتاح فقط لتولد EMF طردية كبيرة جداً نتيجة الانهيار السريع للفيض وزيادة عدد اللفات',
        'يظل مضاءً باستمرار طالما المفتاح مغلق',
      ],
      correctIndex: 1,
      hint: 'زمن انهيار التيار عند فتح المفتاح صغير جداً (Δt صغير) ومع عدد اللفات الكبير تتولد EMF طردية تتجاوز 180V فتسبب وميض المصباح لحظياً.',
    },
  ];

  const activeQuestion = predictQuestions[currentQuestionIdx] || predictQuestions[0];

  const registerChange = useCallback((patch, actionText, signMode = 'opposite') => {
    const merged = {
      switchClosed:
        patch.switchClosed !== undefined ? patch.switchClosed : simRef.current.switchClosed,
      distance: patch.distance !== undefined ? patch.distance : simRef.current.distance,
      rheostat: patch.rheostat !== undefined ? patch.rheostat : simRef.current.rheostat,
      ironCore: patch.ironCore !== undefined ? patch.ironCore : simRef.current.ironCore,
      primaryTurns:
        patch.primaryTurns !== undefined ? patch.primaryTurns : simRef.current.primaryTurns,
      secondaryTurns:
        patch.secondaryTurns !== undefined ? patch.secondaryTurns : simRef.current.secondaryTurns,
    };
    const activeLoad =
      patch.secondaryLoad !== undefined ? patch.secondaryLoad : simRef.current.secondaryLoad;
    const activeMode =
      patch.experimentMode !== undefined ? patch.experimentMode : simRef.current.experimentMode;

    const prevSnap = computePhysicsSnapshot(simRef.current);
    const nextSnap = computePhysicsSnapshot(merged);
    const turnsFactor = (merged.primaryTurns / 11) * 0.45 + (merged.secondaryTurns / 11) * 0.55;
    const rawDelta = Math.abs(nextSnap.fluxStrength - prevSnap.fluxStrength);
    const effectiveDelta = Math.max(0.28, rawDelta * 3.4);
    const emfMagnitude = Math.min(
      15.0,
      (2.2 + effectiveDelta * 7.8 + nextSnap.mutualM * 55) * (0.55 + turnsFactor * 0.45)
    );
    const signedEmf = signMode === 'opposite' ? -emfMagnitude : emfMagnitude;
    const yellowIsSameAsBattery = signMode === 'same';
    const boostPulse = Math.min(0.68, 0.36 + effectiveDelta * 0.65 + nextSnap.mutualM * 3.8);
    const dimPulse = Math.min(0.42, 0.28 + effectiveDelta * 0.28 + nextSnap.mutualM * 1.4);

    const selfTurnsRatio = merged.primaryTurns / 11;
    const selfCoreFactor = merged.ironCore ? 1.85 : 1.0;
    const isOpeningCircuit = patch.switchClosed === false;
    const selfInductanceVal = computeSelfInductanceHenrys({
      turnsN: simRef.current.selfTurnsN,
      lengthCm: simRef.current.selfLengthCm,
      areaCm2: simRef.current.selfAreaCm2,
      ironCore: merged.ironCore,
    });
    const lScaleFactor = Math.max(0.35, Math.min(3.5, Math.sqrt(selfInductanceVal / 0.002)));
    const selfVoltage = isOpeningCircuit
      ? Math.round((145 * selfTurnsRatio * selfCoreFactor + 65) * lScaleFactor)
      : signMode === 'same'
      ? Math.round(42 * selfTurnsRatio * selfCoreFactor * lScaleFactor)
      : -Math.round(18 * selfTurnsRatio * selfCoreFactor * lScaleFactor);

    simRef.current.experimentMode = activeMode;
    simRef.current.switchClosed = merged.switchClosed;
    simRef.current.distance = merged.distance;
    simRef.current.rheostat = merged.rheostat;
    simRef.current.ironCore = merged.ironCore;
    simRef.current.secondaryLoad = activeLoad;
    simRef.current.primaryTurns = merged.primaryTurns;
    simRef.current.secondaryTurns = merged.secondaryTurns;
    simRef.current.latchedSecondarySign = signMode;
    simRef.current.smoothedEmf = signedEmf;
    simRef.current.selfEmf = selfVoltage;
    simRef.current.inducedDeltaGlow = yellowIsSameAsBattery ? boostPulse : -dimPulse;
    simRef.current.latchedAction = actionText;

    if (activeMode === 'self' && isOpeningCircuit) {
      simRef.current.fluorescentFlash = 1.0;
    }
  }, []);

  const handleToggleExperimentMode = useCallback(() => {
    const nextMode = simRef.current.experimentMode === 'mutual' ? 'self' : 'mutual';
    setExperimentMode(nextMode);
    simRef.current.experimentMode = nextMode;
    simRef.current.smoothedEmf = 0;
    simRef.current.selfEmf = 0;
    simRef.current.fluorescentFlash = 0;
    audioRef.current?.playSwitch(nextMode === 'self');

    if (nextMode === 'self') {
      simRef.current.latchedAction =
        'وضع الحث الذاتي للملف الابتدائي: مصباح الفلورسنت متصل على التوازي — افتح المفتاح لمشاهدة الوميض!';
    } else {
      simRef.current.latchedAction = 'وضع الحث المتبادل بين الملفين الابتدائي والثانوي';
    }
  }, []);

  const handleSelectSelfFactorMode = useCallback(() => {
    setExperimentMode('selfFactor');
    simRef.current.experimentMode = 'selfFactor';
    simRef.current.activeSelfFactor = 'N';
    simRef.current.smoothedEmf = 0;
    simRef.current.selfEmf = 0;
    simRef.current.fluorescentFlash = 0;
    audioRef.current?.playSwitch(true);
    simRef.current.latchedAction = 'وضع العوامل المؤثرة على معامل الحث الذاتي (L)';
  }, []);
  const handleSelectDynamoMode = useCallback(() => {
    setExperimentMode('dynamo');
    simRef.current.experimentMode = 'dynamo';
    simRef.current.smoothedEmf = 0;
    simRef.current.selfEmf = 0;
    simRef.current.fluorescentFlash = 0;
    audioRef.current?.playSwitch(true);
    simRef.current.latchedAction = 'وضع المولد الكهربائي (الدينامو)';
  }, []);
  
  const handleSetSecondaryLoad = useCallback((nextLoad) => {
    if (simRef.current.secondaryLoad === nextLoad) return;
    setSecondaryLoad(nextLoad);
    simRef.current.secondaryLoad = nextLoad;
    simRef.current.smoothedEmf = 0;
    simRef.current.inducedDeltaGlow = 0;
    simRef.current.bulbGlow = nextLoad === 'bulb' ? 0.48 : 0;
    audioRef.current?.playSwitch(nextLoad === 'bulb');

    if (nextLoad === 'bulb') {
      simRef.current.latchedAction =
        'تم تركيب وحدة المصباح والبطارية الصغيرة مكان الجلفانومتر وتوصيلها بأسلاك الملف الثانوي';
    } else {
      simRef.current.latchedAction = 'تمت إعادة الجلفانومتر لموضعه وتوصيله بالملف الثانوي';
    }
  }, []);

  const handleToggleSwitch = useCallback(() => {
    const nextClosed = !simRef.current.switchClosed;
    setSwitchClosed(nextClosed);
    audioRef.current?.playSwitch(nextClosed);

    if (nextClosed) {
      registerChange(
        { switchClosed: true },
        simRef.current.experimentMode === 'self'
          ? 'غلق الدائرة في الحث الذاتي: نمو بطيء للتيار وتولّد EMF عكسية صغيرة لا تكفي لإضاءة الفلورسنت'
          : 'غلق مفتاح السكينة: نمو التيار وزيادة الفيض يولّدان EMF عكسية تقاوم الزيادة',
        'opposite'
      );
    } else {
      registerChange(
        { switchClosed: false },
        simRef.current.experimentMode === 'self'
          ? 'فتح الدائرة في الحث الذاتي: انهيار مفاجئ للفيض يولّد EMF طردية كبيرة تسبب وميض الفلورسنت!'
          : 'فتح مفتاح السكينة: انهيار التيار ونقصان الفيض يولّدان EMF طردية تقاوم النقصان',
        'same'
      );
    }
  }, [registerChange]);

  const handleDistanceChange = useCallback(
    (nextVal) => {
      const clamped = Math.max(0.18, Math.min(1.0, Number(nextVal)));
      const prevDist = simRef.current.distance;
      const delta = clamped - prevDist;
      if (Math.abs(delta) < 0.001) return;

      setDistance(clamped);
      const isApproaching = delta < 0;
      audioRef.current?.playTick(isApproaching ? 640 : 420);

      if (isApproaching) {
        registerChange(
          { distance: clamped },
          'تقريب الملف الثانوي: زيادة الفيض المخترق تولّد EMF عكسية تقاوم التقريب',
          'opposite'
        );
      } else {
        registerChange(
          { distance: clamped },
          'إبعاد الملف الثانوي: نقصان الفيض المخترق تولّد EMF طردية تقاوم الإبعاد',
          'same'
        );
      }
    },
    [registerChange]
  );

  const handleRheostatChange = useCallback(
    (nextPct) => {
      const clamped = Math.max(0, Math.min(100, Number(nextPct)));
      const prevRheo = simRef.current.rheostat;
      const delta = clamped - prevRheo;
      if (Math.abs(delta) < 0.5) return;

      setRheostat(clamped);
      if (Math.abs(clamped - simRef.current.lastTickRheostat) >= 6) {
        simRef.current.lastTickRheostat = clamped;
        audioRef.current?.playTick(clamped > prevRheo ? 460 : 620);
      }

      if (delta < 0) {
        registerChange(
          { rheostat: clamped },
          'تقليل مقاومة الريوستات: زيادة التيار والفيض تولّد EMF عكسية تقاوم الزيادة',
          'opposite'
        );
      } else {
        registerChange(
          { rheostat: clamped },
          'زيادة مقاومة الريوستات: نقصان التيار والفيض تولّد EMF طردية تقاوم النقصان',
          'same'
        );
      }
    },
    [registerChange]
  );

  const handlePrimaryTurnsChange = useCallback(
    (nextTurns) => {
      const clamped = Math.max(2, Math.min(30, Math.round(Number(nextTurns))));
      const prevTurns = simRef.current.primaryTurns;
      if (clamped === prevTurns) return;

      const adding = clamped > prevTurns;
      setPrimaryTurns(clamped);
      audioRef.current?.playTick(adding ? 650 : 400);

      if (adding) {
        registerChange(
          { primaryTurns: clamped },
          `زيادة لفات الملف الابتدائي إلى ${clamped} لفة (زيادة الفيض وتولّد EMF عكسية)`,
          'opposite'
        );
      } else {
        registerChange(
          { primaryTurns: clamped },
          `إنقاص لفات الملف الابتدائي إلى ${clamped} لفة (نقصان الفيض وتولّد EMF طردية)`,
          'same'
        );
      }
    },
    [registerChange]
  );

  const handleSecondaryTurnsChange = useCallback(
    (nextTurns) => {
      const clamped = Math.max(2, Math.min(30, Math.round(Number(nextTurns))));
      const prevTurns = simRef.current.secondaryTurns;
      if (clamped === prevTurns) return;

      const adding = clamped > prevTurns;
      setSecondaryTurns(clamped);
      audioRef.current?.playTick(adding ? 680 : 410);

      if (adding) {
        registerChange(
          { secondaryTurns: clamped },
          `زيادة لفات الملف الثانوي إلى ${clamped} لفة (زيادة أثر اللفات على EMF عكسية)`,
          'opposite'
        );
      } else {
        registerChange(
          { secondaryTurns: clamped },
          `إنقاص لفات الملف الثانوي إلى ${clamped} لفة (نقصان أثر اللفات على EMF طردية)`,
          'same'
        );
      }
    },
    [registerChange]
  );

  const handleToggleIronCore = useCallback(() => {
    const nextCore = !simRef.current.ironCore;
    setIronCore(nextCore);
    simRef.current.activeSelfFactor = 'mu';
    audioRef.current?.playCoreSlide(nextCore);

    if (nextCore) {
      registerChange(
        { ironCore: true },
        'إدخال قلب الحديد المطاوع: مضاعفة النفاذية وزيادة الفيض تولّدان EMF عكسية',
        'opposite'
      );
    } else {
      registerChange(
        { ironCore: false },
        'إخراج قلب الحديد المطاوع: انخفاض النفاذية ونقصان الفيض يولّدان EMF طردية',
        'same'
      );
    }
  }, [registerChange]);

  const handleSelfTurnsNChange = useCallback(
    (nextVal) => {
      const clamped = Math.max(10, Math.min(100, Math.round(Number(nextVal))));
      simRef.current.activeSelfFactor = 'N';
      if (clamped === simRef.current.selfTurnsN) return;
      const adding = clamped > simRef.current.selfTurnsN;
      setSelfTurnsN(clamped);
      simRef.current.selfTurnsN = clamped;
      setPrimaryTurns(Math.max(2, Math.min(30, Math.round((clamped / 100) * 28 + 2))));
      audioRef.current?.playTick(adding ? 650 : 420);
      registerChange(
        {},
        `تغيير عدد لفات الملف (N = ${clamped} لفة) في الحث الذاتي`,
        adding ? 'opposite' : 'same'
      );
    },
    [registerChange]
  );

  const handleSelfLengthChange = useCallback(
    (nextVal) => {
      const clamped = Math.max(5, Math.min(60, Number(nextVal)));
      simRef.current.activeSelfFactor = 'l';
      if (Math.abs(clamped - simRef.current.selfLengthCm) < 0.1) return;
      const increasing = clamped > simRef.current.selfLengthCm;
      setSelfLengthCm(clamped);
      simRef.current.selfLengthCm = clamped;
      audioRef.current?.playTick(increasing ? 430 : 610);
      registerChange(
        {},
        `تغيير طول الملف (l = ${clamped.toFixed(1)} سم) في الحث الذاتي`,
        increasing ? 'same' : 'opposite'
      );
    },
    [registerChange]
  );

  const handleSelfAreaChange = useCallback(
    (nextVal) => {
      const clamped = Math.max(5, Math.min(25, Number(nextVal)));
      simRef.current.activeSelfFactor = 'A';
      if (Math.abs(clamped - simRef.current.selfAreaCm2) < 0.1) return;
      const increasing = clamped > simRef.current.selfAreaCm2;
      setSelfAreaCm2(clamped);
      simRef.current.selfAreaCm2 = clamped;
      audioRef.current?.playTick(increasing ? 630 : 440);
      registerChange(
        {},
        `تغيير مساحة مقطع الملف (A = ${clamped.toFixed(1)} سم²) في الحث الذاتي`,
        increasing ? 'opposite' : 'same'
      );
    },
    [registerChange]
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    audioRef.current = new LabAudioEngine();
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(320, container.clientHeight || window.innerHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c8beae');
    scene.fog = new THREE.Fog('#c8beae', 18, 42);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const cameraTarget = new THREE.Vector3(-0.2, 0.9, 0.2);
    let spherical = {
      radius: 9.4,
      phi: 1.08,
      theta: 0.18,
    };

    const updateCameraFromSpherical = () => {
      spherical.phi = Math.max(0.22, Math.min(Math.PI * 0.49, spherical.phi));
      spherical.radius = Math.max(4.5, Math.min(18.5, spherical.radius));
      cameraTarget.x = Math.max(-5.5, Math.min(5.5, cameraTarget.x));
      cameraTarget.y = Math.max(0.25, Math.min(4.2, cameraTarget.y));
      cameraTarget.z = Math.max(-5.5, Math.min(5.5, cameraTarget.z));

      const sinPhi = Math.sin(spherical.phi);
      camera.position.set(
        cameraTarget.x + spherical.radius * sinPhi * Math.sin(spherical.theta),
        cameraTarget.y + spherical.radius * Math.cos(spherical.phi),
        cameraTarget.z + spherical.radius * sinPhi * Math.cos(spherical.theta)
      );
      camera.lookAt(cameraTarget);
    };
    updateCameraFromSpherical();

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight('#fff8eb', 0.65);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight('#fffdf7', '#8c7d68', 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff5e4', 1.45);
    keyLight.position.set(5.5, 9.5, 6.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 8.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.45);
    rimLight.position.set(-7, 5, -5);
    scene.add(rimLight);

    const floorTex = createLabFloorTexture();
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72,
        metalness: 0.05,
      })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -2.2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const wallMat = new THREE.MeshStandardMaterial({
      color: '#dfd5c5',
      roughness: 0.85,
      metalness: 0.02,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 14), wallMat);
    backWall.position.set(0, 4.8, -6.2);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 14), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-14.5, 4.8, 0);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(36, 14), wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(14.5, 4.8, 0);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    const initialBoardTex = createChalkboardTexture({
      emf2Value: 0,
      selfInductanceH: 0,
      fluxLabel: 'نمو الفيض عند الغلق / زيادة الفيض (dΦ/dt > 0)',
      emfBadgeLabel: 'EMF عكسية • تقاوم زيادة الفيض وتُكوّن قطباً مشابهاً (S يسار • N يمين)',
      emfMode: 'reverse',
      actionText: 'حالة البداية: غلق الدائرة الابتدائية وتولّد EMF عكسية تقاوم نمو الفيض',
      primaryTurnsCount: simRef.current.primaryTurns,
      secondaryTurnsCount: simRef.current.secondaryTurns,
      isSelfInductanceMode: false,
      isSelfFactorMode: false,
      activeSelfFactor: 'N',
      selfTurnsN: simRef.current.selfTurnsN,
      selfLengthCm: simRef.current.selfLengthCm,
      selfAreaCm2: simRef.current.selfAreaCm2,
      ironCore: simRef.current.ironCore,
      switchClosed: true,
      flashIntensity: 0,
    });
    const chalkboardMat = new THREE.MeshStandardMaterial({
      map: initialBoardTex,
      roughness: 0.58,
      metalness: 0.05,
    });
    const chalkboardGroup = new THREE.Group();
    chalkboardGroup.position.set(0, 3.65, -6.04);
    scene.add(chalkboardGroup);

    const boardBacking = new THREE.Mesh(
      new THREE.BoxGeometry(10.8, 5.18, 0.14),
      new THREE.MeshStandardMaterial({ color: '#5c3a1e', roughness: 0.55, metalness: 0.1 })
    );
    boardBacking.castShadow = true;
    chalkboardGroup.add(boardBacking);

    const boardScreen = new THREE.Mesh(new THREE.PlaneGeometry(10.45, 4.9), chalkboardMat);
    boardScreen.position.set(0, 0, 0.08);
    chalkboardGroup.add(boardScreen);
    const dynamoRig = createDynamoRig(scene);

    
    let lastBoardSignature = '';
    let lastBoardUpdateMs = 0;
    const syncWallChalkboard = ({
      emf2Val,
      selfLVal = 0,
      fluxText,
      badgeText,
      modeText,
      actionStr,
      pTurns,
      sTurns,
      isSelfModeFlag = false,
      isSelfFactorFlag = false,
      activeFactorFlag = 'N',
      sTurnsN = 40,
      sLengthCm = 15,
      sAreaCm2 = 12,
      ironCoreFlag = false,
      isSwitchClosedFlag = true,
      flashValFlag = 0,
      nowMs = 0,
    }) => {
      const roundedEmf = Number(emf2Val).toFixed(1);
      const roundedL = Number(selfLVal).toExponential(3);
      const flashBucket = flashValFlag > 0.12 ? 'flash' : 'idle';
      const sig = `${roundedEmf}|${roundedL}|${fluxText}|${badgeText}|${modeText}|${actionStr}|${pTurns}|${sTurns}|${isSelfModeFlag}|${isSelfFactorFlag}|${activeFactorFlag}|${sTurnsN}|${sLengthCm}|${sAreaCm2}|${ironCoreFlag}|${isSwitchClosedFlag}|${flashBucket}`;
      if (sig === lastBoardSignature || nowMs - lastBoardUpdateMs < 140) return;
      lastBoardSignature = sig;
      lastBoardUpdateMs = nowMs;

      const nextTex = createChalkboardTexture({
        emf2Value: Number(emf2Val),
        selfInductanceH: Number(selfLVal),
        fluxLabel: fluxText,
        emfBadgeLabel: badgeText,
        emfMode: modeText,
        actionText: actionStr,
        primaryTurnsCount: pTurns,
        secondaryTurnsCount: sTurns,
        isSelfInductanceMode: isSelfModeFlag,
        isSelfFactorMode: isSelfFactorFlag,
        activeSelfFactor: activeFactorFlag,
        selfTurnsN: sTurnsN,
        selfLengthCm: sLengthCm,
        selfAreaCm2: sAreaCm2,
        ironCore: ironCoreFlag,
        switchClosed: isSwitchClosedFlag,
        flashIntensity: flashValFlag,
      });
      const prevMap = chalkboardMat.map;
      chalkboardMat.map = nextTex;
      chalkboardMat.needsUpdate = true;
      if (prevMap) {
        prevMap.dispose();
      }
    };

    const benchTop = new THREE.Mesh(
      new THREE.BoxGeometry(17.5, 0.28, 7.6),
      new THREE.MeshStandardMaterial({
        color: '#23272e',
        roughness: 0.42,
        metalness: 0.18,
      })
    );
    benchTop.position.set(0, -0.14, 0.4);
    benchTop.receiveShadow = true;
    benchTop.castShadow = true;
    scene.add(benchTop);

    const legGeo = new THREE.BoxGeometry(0.35, 1.95, 0.35);
    const legMat = new THREE.MeshStandardMaterial({
      color: '#383e47',
      roughness: 0.5,
      metalness: 0.65,
    });
    const legPositions = [
      [-8.1, -1.25, -2.9],
      [8.1, -1.25, -2.9],
      [-8.1, -1.25, 3.7],
      [8.1, -1.25, 3.7],
    ];
    legPositions.forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      scene.add(leg);
    });

    const copperMat = new THREE.MeshStandardMaterial({
      color: '#d97724',
      roughness: 0.24,
      metalness: 0.88,
    });
    const bobbinMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.15,
      metalness: 0.05,
      transmission: 0.55,
      transparent: true,
      opacity: 0.48,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.9,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.28,
      metalness: 0.86,
    });
    const darkRubberMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.78,
      metalness: 0.1,
    });

    const interactiveMeshes = [];

    const primaryGroup = new THREE.Group();
    primaryGroup.position.set(2.35, 1.05, -0.2);
    scene.add(primaryGroup);

    const pBase = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 1.5), darkRubberMat);
    pBase.position.y = -1.05;
    pBase.castShadow = true;
    pBase.receiveShadow = true;
    primaryGroup.add(pBase);

    const pBobbin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 1.95, 32, 1, true),
      bobbinMat
    );
    pBobbin.rotation.z = Math.PI / 2;
    pBobbin.castShadow = true;
    primaryGroup.add(pBobbin);

    const pFlangeGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.07, 32);
    const pFlangeLeft = new THREE.Mesh(pFlangeGeo, bobbinMat);
    pFlangeLeft.rotation.z = Math.PI / 2;
    pFlangeLeft.position.x = -0.96;
    pFlangeLeft.userData.dragRole = 'primaryLength';
    interactiveMeshes.push(pFlangeLeft);
    primaryGroup.add(pFlangeLeft);

    const pFlangeRight = new THREE.Mesh(pFlangeGeo, bobbinMat);
    pFlangeRight.rotation.z = Math.PI / 2;
    pFlangeRight.position.x = 0.96;
    pFlangeRight.userData.dragRole = 'primaryLength';
    interactiveMeshes.push(pFlangeRight);
    primaryGroup.add(pFlangeRight);

    pBobbin.userData.dragRole = 'primaryArea';
    interactiveMeshes.push(pBobbin);

    const pTurnGeo = new THREE.TorusGeometry(0.76, 0.036, 12, 36);
    const primaryTurnsGroup = new THREE.Group();
    primaryGroup.add(primaryTurnsGroup);
    const MAX_RENDERED_TURNS = 100;
    const primaryTurnMeshes = [];
    for (let i = 0; i < MAX_RENDERED_TURNS; i++) {
      const turn = new THREE.Mesh(pTurnGeo, copperMat);
      turn.rotation.y = Math.PI / 2;
      turn.castShadow = true;
      primaryTurnsGroup.add(turn);
      primaryTurnMeshes.push(turn);
    }

    const rebuildPrimaryTurnsVisual = (count) => {
      const clampedCount = Math.max(2, Math.min(MAX_RENDERED_TURNS, Math.round(count)));
      const span = 1.62;
      for (let i = 0; i < MAX_RENDERED_TURNS; i++) {
        const mesh = primaryTurnMeshes[i];
        if (i < clampedCount) {
          mesh.visible = true;
          const ratio = clampedCount === 1 ? 0.5 : i / (clampedCount - 1);
          mesh.position.x = -0.81 + ratio * span;
          const tubeScale =
            clampedCount > 60
              ? 0.36
              : clampedCount > 35
              ? 0.5
              : clampedCount > 22
              ? 0.68
              : clampedCount > 14
              ? 0.84
              : 1.0;
          mesh.scale.set(1, 1, tubeScale);
        } else {
          mesh.visible = false;
        }
      }
    };
    rebuildPrimaryTurnsVisual(simRef.current.primaryTurns);

    const redArrowTex = createArrowTexture('#ef4444', '#7f1d1d');
    const primaryArrows = [];
    for (let i = 0; i < 5; i++) {
      const arrowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: redArrowTex, transparent: true, depthTest: false })
      );
      arrowSprite.scale.set(0.34, 0.34, 1);
      arrowSprite.position.set(-0.66 + i * 0.33, 0.12, 0.84);
      primaryGroup.add(arrowSprite);
      primaryArrows.push(arrowSprite);
    }

    const northTex = createPoleBadgeTexture('N', '#dc2626', '#fecaca');
    const southTex = createPoleBadgeTexture('S', '#2563eb', '#bfdbfe');

    const pNorthSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: northTex, transparent: true, depthTest: false })
    );
    pNorthSprite.scale.set(0.46, 0.46, 1);
    pNorthSprite.position.set(-1.18, 0.88, 0.15);
    primaryGroup.add(pNorthSprite);

    const pSouthSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: southTex, transparent: true, depthTest: false })
    );
    pSouthSprite.scale.set(0.46, 0.46, 1);
    pSouthSprite.position.set(1.18, 0.88, 0.15);
    primaryGroup.add(pSouthSprite);

    const secondaryGroup = new THREE.Group();
    secondaryGroup.position.set(-2.35, 1.05, -0.2);
    scene.add(secondaryGroup);

    const sBase = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 1.5), darkRubberMat);
    sBase.position.y = -1.05;
    sBase.castShadow = true;
    sBase.receiveShadow = true;
    secondaryGroup.add(sBase);

    const sBobbin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.84, 1.95, 32, 1, true),
      bobbinMat
    );
    sBobbin.rotation.z = Math.PI / 2;
    sBobbin.castShadow = true;
    secondaryGroup.add(sBobbin);

    const sFlangeGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.07, 32);
    const sFlangeLeft = new THREE.Mesh(sFlangeGeo, bobbinMat);
    sFlangeLeft.rotation.z = Math.PI / 2;
    sFlangeLeft.position.x = -0.96;
    secondaryGroup.add(sFlangeLeft);

    const sFlangeRight = new THREE.Mesh(sFlangeGeo, bobbinMat);
    sFlangeRight.rotation.z = Math.PI / 2;
    sFlangeRight.position.x = 0.96;
    secondaryGroup.add(sFlangeRight);

    const sTurnGeo = new THREE.TorusGeometry(0.88, 0.036, 12, 36);
    const secondaryTurnsGroup = new THREE.Group();
    secondaryGroup.add(secondaryTurnsGroup);
    const secondaryTurnMeshes = [];
    for (let i = 0; i < MAX_RENDERED_TURNS; i++) {
      const turn = new THREE.Mesh(sTurnGeo, copperMat);
      turn.rotation.y = Math.PI / 2;
      turn.castShadow = true;
      secondaryTurnsGroup.add(turn);
      secondaryTurnMeshes.push(turn);
    }

    const rebuildSecondaryTurnsVisual = (count) => {
      const clampedCount = Math.max(2, Math.min(MAX_RENDERED_TURNS, Math.round(count)));
      const span = 1.62;
      for (let i = 0; i < MAX_RENDERED_TURNS; i++) {
        const mesh = secondaryTurnMeshes[i];
        if (i < clampedCount) {
          mesh.visible = true;
          const ratio = clampedCount === 1 ? 0.5 : i / (clampedCount - 1);
          mesh.position.x = -0.81 + ratio * span;
          const tubeScale = clampedCount > 22 ? 0.68 : clampedCount > 14 ? 0.84 : 1.0;
          mesh.scale.set(tubeScale, tubeScale, 1);
        } else {
          mesh.visible = false;
        }
      }
    };
    rebuildSecondaryTurnsVisual(simRef.current.secondaryTurns);

    const createBenchSpool = (posX, posY, posZ, dragRole) => {
      const spoolGroup = new THREE.Group();
      spoolGroup.position.set(posX, posY, posZ);
      scene.add(spoolGroup);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.9), darkRubberMat);
      base.position.y = -0.4;
      base.castShadow = true;
      base.receiveShadow = true;
      spoolGroup.add(base);

      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.92, 24),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.85 })
      );
      core.rotation.z = Math.PI / 2;
      core.castShadow = true;
      spoolGroup.add(core);

      const flangeGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.045, 24);
      const flangeL = new THREE.Mesh(flangeGeo, bobbinMat);
      flangeL.rotation.z = Math.PI / 2;
      flangeL.position.x = -0.45;
      spoolGroup.add(flangeL);

      const flangeR = new THREE.Mesh(flangeGeo, bobbinMat);
      flangeR.rotation.z = Math.PI / 2;
      flangeR.position.x = 0.45;
      spoolGroup.add(flangeR);

      const windingsGroup = new THREE.Group();
      spoolGroup.add(windingsGroup);
      const turnGeo = new THREE.TorusGeometry(0.32, 0.024, 10, 28);
      for (let i = 0; i < 12; i++) {
        const tMesh = new THREE.Mesh(turnGeo, copperMat);
        tMesh.rotation.y = Math.PI / 2;
        tMesh.position.x = -0.34 + (i / 11) * 0.68;
        tMesh.castShadow = true;
        windingsGroup.add(tMesh);
      }

      spoolGroup.traverse((child) => {
        if (child.isMesh) {
          child.userData.dragRole = dragRole;
          interactiveMeshes.push(child);
        }
      });

      return { spoolGroup, windingsGroup };
    };

    const primarySpool = createBenchSpool(0.75, 0.48, 0.78, 'primarySpool');
    const secondarySpool = createBenchSpool(-0.85, 0.48, 0.78, 'secondarySpool');

    const blueArrowTex = createArrowTexture('#38bdf8', '#0369a1');
    const secondaryBlueArrows = [];
    for (let i = 0; i < 5; i++) {
      const arrowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: blueArrowTex, transparent: true, depthTest: false })
      );
      arrowSprite.scale.set(0.32, 0.32, 1);
      arrowSprite.position.set(-0.66 + i * 0.33, 0.24, 0.96);
      arrowSprite.visible = false;
      secondaryGroup.add(arrowSprite);
      secondaryBlueArrows.push(arrowSprite);
    }

    const yellowArrowTex = createArrowTexture('#facc15', '#854d0e');
    const secondaryYellowArrows = [];
    for (let i = 0; i < 5; i++) {
      const arrowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: yellowArrowTex, transparent: true, depthTest: false })
      );
      arrowSprite.scale.set(0.34, 0.34, 1);
      arrowSprite.position.set(-0.66 + i * 0.33, -0.06, 0.98);
      secondaryGroup.add(arrowSprite);
      secondaryYellowArrows.push(arrowSprite);
    }

    const sLeftPoleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: northTex, transparent: true, depthTest: false })
    );
    sLeftPoleSprite.scale.set(0.46, 0.46, 1);
    sLeftPoleSprite.position.set(-1.18, 0.94, 0.15);
    secondaryGroup.add(sLeftPoleSprite);

    const sRightPoleSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: southTex, transparent: true, depthTest: false })
    );
    sRightPoleSprite.scale.set(0.46, 0.46, 1);
    sRightPoleSprite.position.set(1.18, 0.94, 0.15);
    secondaryGroup.add(sRightPoleSprite);

    secondaryGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.dragRole = 'distance';
        interactiveMeshes.push(child);
      }
    });

    const ironCoreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 5.2, 28),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.35,
        metalness: 0.85,
      })
    );
    ironCoreMesh.rotation.z = Math.PI / 2;
    ironCoreMesh.position.set(4.6, 1.05, -0.2);
    ironCoreMesh.castShadow = true;
    ironCoreMesh.userData.dragRole = 'ironCore';
    scene.add(ironCoreMesh);
    interactiveMeshes.push(ironCoreMesh);

    const batteryGroup = new THREE.Group();
    batteryGroup.position.set(4.55, 0.55, 2.25);
    scene.add(batteryGroup);

    const battBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 1.1, 1.05),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.2 })
    );
    battBody.castShadow = true;
    battBody.receiveShadow = true;
    batteryGroup.add(battBody);

    const battTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.58, 0.16, 1.08),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 })
    );
    battTop.position.y = 0.55;
    batteryGroup.add(battTop);

    const posPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.26, 16),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3, metalness: 0.7 })
    );
    posPost.position.set(-0.42, 0.72, 0);
    batteryGroup.add(posPost);

    const negPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.26, 16),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.3, metalness: 0.7 })
    );
    negPost.position.set(0.42, 0.72, 0);
    batteryGroup.add(negPost);

    const switchGroup = new THREE.Group();
    switchGroup.position.set(2.35, 0.16, 2.35);
    scene.add(switchGroup);

    const swBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.85), darkRubberMat);
    swBase.castShadow = true;
    swBase.receiveShadow = true;
    switchGroup.add(swBase);

    const swPivotPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.34, 16),
      brassMat
    );
    swPivotPost.position.set(-0.42, 0.22, 0);
    switchGroup.add(swPivotPost);

    const swContactPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.34, 16),
      brassMat
    );
    swContactPost.position.set(0.42, 0.22, 0);
    switchGroup.add(swContactPost);

    const swBladePivot = new THREE.Group();
    swBladePivot.position.set(-0.42, 0.36, 0);
    switchGroup.add(swBladePivot);

    const swBlade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.12), chromeMat);
    swBlade.position.set(0.42, 0, 0);
    swBladePivot.add(swBlade);

    const swHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.36, 16),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.4 })
    );
    swHandle.rotation.z = Math.PI / 2;
    swHandle.position.set(0.98, 0.04, 0);
    swBladePivot.add(swHandle);

    switchGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.dragRole = 'switch';
        interactiveMeshes.push(child);
      }
    });

    const rheoGroup = new THREE.Group();
    rheoGroup.position.set(0.15, 0.2, 2.45);
    scene.add(rheoGroup);

    const rheoBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.75), darkRubberMat);
    rheoBase.castShadow = true;
    rheoBase.receiveShadow = true;
    rheoGroup.add(rheoBase);

    const rheoCoilCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 1.7, 20),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.45, metalness: 0.75 })
    );
    rheoCoilCylinder.rotation.z = Math.PI / 2;
    rheoCoilCylinder.position.y = 0.24;
    rheoGroup.add(rheoCoilCylinder);

    const rheoRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 1.85, 16),
      chromeMat
    );
    rheoRod.rotation.z = Math.PI / 2;
    rheoRod.position.y = 0.56;
    rheoGroup.add(rheoRod);

    const rheoSlider = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.34),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.4 })
    );
    rheoSlider.position.set(0, 0.48, 0);
    rheoSlider.castShadow = true;
    rheoGroup.add(rheoSlider);

    rheoGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.dragRole = 'rheostat';
        interactiveMeshes.push(child);
      }
    });

    const priWireMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.45,
      metalness: 0.15,
    });
    const makeTube = (pts, mat) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.032, 10, false), mat);
      mesh.castShadow = true;
      return mesh;
    };

    scene.add(
      makeTube(
        [
          [4.13, 1.25, 2.25],
          [3.6, 0.08, 2.55],
          [1.93, 0.45, 2.35],
        ],
        priWireMat
      )
    );
    scene.add(
      makeTube(
        [
          [3.19, 0.45, 2.35],
          [1.8, 0.08, 2.65],
          [0.15, 0.65, 2.45],
        ],
        priWireMat
      )
    );
    scene.add(
      makeTube(
        [
          [0.15, 0.65, 2.45],
          [1.4, 0.08, 1.3],
          [2.55, 0.12, 0.35],
        ],
        priWireMat
      )
    );
    scene.add(
      makeTube(
        [
          [4.97, 1.25, 2.25],
          [5.4, 0.08, 1.2],
          [2.75, 0.12, -0.75],
        ],
        priWireMat
      )
    );

    const selfFluorescentGroup = new THREE.Group();
    selfFluorescentGroup.position.set(2.35, 2.55, -0.2);
    selfFluorescentGroup.visible = false;
    scene.add(selfFluorescentGroup);

    const flBracketMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.7,
    });
    const flLeftHolder = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.34, 0.28),
      flBracketMat
    );
    flLeftHolder.position.set(-1.12, 0, 0);
    flLeftHolder.castShadow = true;
    selfFluorescentGroup.add(flLeftHolder);

    const flRightHolder = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.34, 0.28),
      flBracketMat
    );
    flRightHolder.position.set(1.12, 0, 0);
    flRightHolder.castShadow = true;
    selfFluorescentGroup.add(flRightHolder);

    const flCapLeft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.12, 18),
      chromeMat
    );
    flCapLeft.rotation.z = Math.PI / 2;
    flCapLeft.position.set(-0.98, 0, 0);
    selfFluorescentGroup.add(flCapLeft);

    const flCapRight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.12, 18),
      chromeMat
    );
    flCapRight.rotation.z = Math.PI / 2;
    flCapRight.position.set(0.98, 0, 0);
    selfFluorescentGroup.add(flCapRight);

    const fluorescentTubeMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      emissive: '#38bdf8',
      emissiveIntensity: 0.05,
      roughness: 0.18,
      metalness: 0.05,
      transmission: 0.45,
      transparent: true,
      opacity: 0.92,
    });
    const fluorescentTubeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 1.88, 24),
      fluorescentTubeMat
    );
    fluorescentTubeMesh.rotation.z = Math.PI / 2;
    selfFluorescentGroup.add(fluorescentTubeMesh);

    const fluorescentPointLight = new THREE.PointLight('#7dd3fc', 0, 7.5);
    fluorescentPointLight.position.set(0, -0.1, 0.35);
    selfFluorescentGroup.add(fluorescentPointLight);

    const flWireMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.38,
      metalness: 0.25,
    });
    selfFluorescentGroup.add(
      makeTube(
        [
          [-1.12, 0, 0],
          [-1.25, -0.75, 0],
          [-0.95, -1.42, 0],
        ],
        flWireMat
      )
    );
    selfFluorescentGroup.add(
      makeTube(
        [
          [1.12, 0, 0],
          [1.25, -0.75, 0],
          [0.95, -1.42, 0],
        ],
        flWireMat
      )
    );

    const GALVO_ACTIVE_POS = new THREE.Vector3(-4.35, 0.95, 2.35);
    const GALVO_STOWED_POS = new THREE.Vector3(-7.4, 0.95, -2.4);
    const BULB_PARK_POS = new THREE.Vector3(-6.6, 0.08, 2.7);
    const BULB_SLOT_POS = new THREE.Vector3(-4.35, 0.08, 2.35);

    const galvoGroup = new THREE.Group();
    galvoGroup.position.copy(GALVO_ACTIVE_POS);
    galvoGroup.rotation.y = 0.36;
    scene.add(galvoGroup);

    const galvoCase = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 1.75, 0.9),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.35 })
    );
    galvoCase.castShadow = true;
    galvoCase.receiveShadow = true;
    galvoGroup.add(galvoCase);

    const dialTex = createGalvanometerDialTexture();
    const dialFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.35 })
    );
    dialFace.position.set(0, 0.05, 0.46);
    galvoGroup.add(dialFace);

    const needlePivot = new THREE.Group();
    needlePivot.position.set(0, -0.28, 0.475);
    galvoGroup.add(needlePivot);

    const needleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.95, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#b91c1c',
        emissiveIntensity: 0.35,
      })
    );
    needleMesh.position.y = 0.45;
    needlePivot.add(needleMesh);

    const glassCover = new THREE.Mesh(
      new THREE.PlaneGeometry(1.44, 1.44),
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.16,
        roughness: 0.08,
        metalness: 0.1,
      })
    );
    glassCover.position.set(0, 0.05, 0.485);
    galvoGroup.add(glassCover);

    galvoGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.dragRole = 'galvanometer';
        interactiveMeshes.push(child);
      }
    });

    const bulbGroup = new THREE.Group();
    bulbGroup.position.copy(BULB_PARK_POS);
    scene.add(bulbGroup);

    const sharedUnitBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.16, 1.05),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.15 })
    );
    sharedUnitBase.position.set(0, 0.08, 0);
    sharedUnitBase.castShadow = true;
    sharedUnitBase.receiveShadow = true;
    bulbGroup.add(sharedUnitBase);

    const bulbSocket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.24, 24),
      darkRubberMat
    );
    bulbSocket.position.set(-0.38, 0.26, 0);
    bulbSocket.castShadow = true;
    bulbSocket.receiveShadow = true;
    bulbGroup.add(bulbSocket);

    const bulbScrewBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.18, 24),
      brassMat
    );
    bulbScrewBase.position.set(-0.38, 0.43, 0);
    bulbScrewBase.castShadow = true;
    bulbGroup.add(bulbScrewBase);

    const bulbGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#fffbeb',
      emissive: '#ff9800',
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.6,
      transparent: true,
      opacity: 0.86,
    });
    const bulbGlass = new THREE.Mesh(new THREE.SphereGeometry(0.41, 28, 24), bulbGlassMat);
    bulbGlass.position.set(-0.38, 0.82, 0);
    bulbGlass.scale.set(0.95, 1.15, 0.95);
    bulbGlass.castShadow = true;
    bulbGroup.add(bulbGlass);

    const filamentMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#ff6d00',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    const filamentMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.022, 10, 20),
      filamentMat
    );
    filamentMesh.position.set(-0.38, 0.78, 0);
    bulbGroup.add(filamentMesh);

    const bulbGlowLight = new THREE.PointLight('#ffae34', 1.4, 5.2);
    bulbGlowLight.position.set(-0.38, 0.85, 0.1);
    bulbGroup.add(bulbGlowLight);

    const smallBattBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.68, 0.54),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.35 })
    );
    smallBattBody.position.set(0.42, 0.5, 0);
    smallBattBody.castShadow = true;
    smallBattBody.receiveShadow = true;
    bulbGroup.add(smallBattBody);

    const plusCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3, metalness: 0.7 })
    );
    plusCap.position.set(0.24, 0.9, 0.12);
    bulbGroup.add(plusCap);

    const minusCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.3, metalness: 0.7 })
    );
    minusCap.position.set(0.6, 0.9, 0.12);
    bulbGroup.add(minusCap);

    const plusSignTex = createTerminalSignTexture('+', '#dc2626', '#fecaca');
    const minusSignTex = createTerminalSignTexture('-', '#2563eb', '#bfdbfe');

    const plusBadge = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: plusSignTex, transparent: true, depthTest: false })
    );
    plusBadge.scale.set(0.26, 0.26, 1);
    plusBadge.position.set(0.24, 1.12, 0.14);
    bulbGroup.add(plusBadge);

    const minusBadge = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: minusSignTex, transparent: true, depthTest: false })
    );
    minusBadge.scale.set(0.26, 0.26, 1);
    minusBadge.position.set(0.6, 1.12, 0.14);
    bulbGroup.add(minusBadge);

    const jumperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, 0.2, 0.28),
      new THREE.Vector3(0.02, 0.18, 0.36),
      new THREE.Vector3(0.42, 0.22, 0.28),
    ]);
    const jumperWire = new THREE.Mesh(
      new THREE.TubeGeometry(jumperCurve, 16, 0.024, 8, false),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 })
    );
    bulbGroup.add(jumperWire);

    bulbGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.dragRole = 'bulb';
        interactiveMeshes.push(child);
      }
    });

    const dropZoneRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.12, 36),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    dropZoneRing.rotation.x = -Math.PI / 2;
    dropZoneRing.position.set(GALVO_ACTIVE_POS.x, 0.03, GALVO_ACTIVE_POS.z);
    scene.add(dropZoneRing);

    const secWireMat = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.45,
      metalness: 0.15,
    });
    const secWireGroup = new THREE.Group();
    scene.add(secWireGroup);

    const batteryWireDotsGroup = new THREE.Group();
    scene.add(batteryWireDotsGroup);
    const batteryWireDots = [];
    const batteryDotGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const batteryDotMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.65,
      roughness: 0.2,
      transparent: true,
      opacity: 1,
    });
    for (let i = 0; i < 18; i++) {
      const dotMesh = new THREE.Mesh(batteryDotGeo, batteryDotMat);
      dotMesh.visible = false;
      batteryWireDotsGroup.add(dotMesh);
      batteryWireDots.push({
        mesh: dotMesh,
        phase: i / 18,
      });
    }

    let wireCurveA = null;
    let wireCurveB = null;
    let lastWireAnchorKey = '';

    const rebuildSecondaryWires = (targetPos, isBulbMode, secCoilX) => {
      const endY = isBulbMode ? 0.18 : 0.25;
      const endZ = isBulbMode ? targetPos.z : targetPos.z + 0.25;
      const leftAnchorX = isBulbMode ? targetPos.x - 0.58 : targetPos.x - 0.34;
      const rightAnchorX = isBulbMode ? targetPos.x + 0.58 : targetPos.x + 0.34;
      const coilAttachX = secCoilX + 0.2;

      const key = `${isBulbMode}|${coilAttachX.toFixed(2)}|${leftAnchorX.toFixed(2)}|${rightAnchorX.toFixed(2)}|${endY.toFixed(2)}|${endZ.toFixed(2)}`;
      if (key === lastWireAnchorKey) return;
      lastWireAnchorKey = key;

      while (secWireGroup.children.length > 0) {
        const child = secWireGroup.children[0];
        secWireGroup.remove(child);
        if (child.geometry) child.geometry.dispose();
      }

      const wA = new THREE.CatmullRomCurve3([
        new THREE.Vector3(coilAttachX, 0.14, 0.45),
        new THREE.Vector3((coilAttachX + leftAnchorX) * 0.5, 0.08, 1.45),
        new THREE.Vector3(leftAnchorX, endY, endZ),
      ]);
      const wB = new THREE.CatmullRomCurve3([
        new THREE.Vector3(coilAttachX, 0.14, -0.45),
        new THREE.Vector3((coilAttachX + rightAnchorX) * 0.5, 0.08, 0.95),
        new THREE.Vector3(rightAnchorX, endY, endZ),
      ]);
      wireCurveA = wA;
      wireCurveB = wB;
      secWireGroup.add(new THREE.Mesh(new THREE.TubeGeometry(wA, 24, 0.032, 10, false), secWireMat));
      secWireGroup.add(new THREE.Mesh(new THREE.TubeGeometry(wB, 24, 0.032, 10, false), secWireMat));
    };
    rebuildSecondaryWires(GALVO_ACTIVE_POS, false, secondaryGroup.position.x);

    const fluxStreamGroup = new THREE.Group();
    scene.add(fluxStreamGroup);
    const fluxParticles = [];
    const particleGeo = new THREE.SphereGeometry(0.05, 10, 10);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 1.2,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(particleGeo, mat);
      fluxStreamGroup.add(mesh);
      fluxParticles.push({
        mesh,
        phase: i / 24,
        lane: i % 3,
      });
    }

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.2);
    const bulbDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
    const galvoDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95);
    const hitPoint = new THREE.Vector3();

    const activePointers = new Map();
    let activeDragRole = null;
    let pointerDownScreenPos = { x: 0, y: 0 };
    let lastSinglePos = { x: 0, y: 0 };
    let bulbDragPos = new THREE.Vector3().copy(BULB_PARK_POS);
    let galvoDragPos = new THREE.Vector3().copy(GALVO_ACTIVE_POS);
    let twoFingerState = {
      active: false,
      dist: 0,
      centerX: 0,
      centerY: 0,
    };

    const updateNDC = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const handlePointerDown = (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      pointerDownScreenPos = { x: e.clientX, y: e.clientY };
      lastSinglePos = { x: e.clientX, y: e.clientY };

      if (activePointers.size >= 2) {
        activeDragRole = null;
        setActiveTouchTarget(null);
        const pts = Array.from(activePointers.values());
        const dx = pts[0].x - pts[1].x;
        const dy = pts[0].y - pts[1].y;
        twoFingerState = {
          active: true,
          dist: Math.hypot(dx, dy),
          centerX: (pts[0].x + pts[1].x) * 0.5,
          centerY: (pts[0].y + pts[1].y) * 0.5,
        };
        return;
      }

      updateNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const role = hits[0].object.userData.dragRole;
        if (role === 'switch') {
          handleToggleSwitch();
          return;
        }
        if (role === 'ironCore') {
          handleToggleIronCore();
          return;
        }
        if (role === 'bulb') {
          bulbDragPos.copy(bulbGroup.position);
          activeDragRole = 'bulb';
          setActiveTouchTarget('bulb');
          return;
        }
        if (role === 'galvanometer') {
          galvoDragPos.copy(galvoGroup.position);
          activeDragRole = 'galvanometer';
          setActiveTouchTarget('galvanometer');
          return;
        }
        if (
          role === 'distance' ||
          role === 'rheostat' ||
          role === 'primarySpool' ||
          role === 'secondarySpool' ||
          role === 'primaryLength' ||
          role === 'primaryArea'
        ) {
          activeDragRole = role;
          setActiveTouchTarget(role);
          return;
        }
      }

      activeDragRole = 'cameraOrbit';
    };

    const handlePointerMove = (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size >= 2) {
        const pts = Array.from(activePointers.values());
        const dx = pts[0].x - pts[1].x;
        const dy = pts[0].y - pts[1].y;
        const newDist = Math.hypot(dx, dy);
        const newCx = (pts[0].x + pts[1].x) * 0.5;
        const newCy = (pts[0].y + pts[1].y) * 0.5;

        if (twoFingerState.active) {
          const zoomDelta = (twoFingerState.dist - newDist) * 0.018;
          spherical.radius += zoomDelta;

          const panDx = newCx - twoFingerState.centerX;
          const panDy = newCy - twoFingerState.centerY;
          cameraTarget.x -= panDx * 0.008;
          cameraTarget.y += panDy * 0.008;
          spherical.theta -= panDx * 0.004;
          spherical.phi -= panDy * 0.004;
          updateCameraFromSpherical();
        }

        twoFingerState = {
          active: true,
          dist: newDist,
          centerX: newCx,
          centerY: newCy,
        };
        return;
      }

      const moveDx = e.clientX - lastSinglePos.x;
      const moveDy = e.clientY - lastSinglePos.y;
      const prevClientX = lastSinglePos.x;
      const prevClientY = lastSinglePos.y;
      lastSinglePos = { x: e.clientX, y: e.clientY };

      if (activeDragRole === 'primaryLength') {
        const deltaL = moveDx * 0.22;
        if (Math.abs(deltaL) >= 0.25) {
          handleSelfLengthChange(Number((simRef.current.selfLengthCm + deltaL).toFixed(1)));
        }
        return;
      }

      if (activeDragRole === 'primaryArea') {
        const deltaA = -moveDy * 0.09;
        if (Math.abs(deltaA) >= 0.25) {
          handleSelfAreaChange(Number((simRef.current.selfAreaCm2 + deltaA).toFixed(1)));
        }
        return;
      }

      if (activeDragRole === 'primarySpool' || activeDragRole === 'secondarySpool') {
        const isPriSpool = activeDragRole === 'primarySpool';
        const rect = renderer.domElement.getBoundingClientRect();
        const cx = rect.left + rect.width * (isPriSpool ? 0.56 : 0.44);
        const cy = rect.top + rect.height * 0.56;
        const prevX = prevClientX - cx;
        const prevY = prevClientY - cy;
        const currX = e.clientX - cx;
        const currY = e.clientY - cy;
        const cross = prevX * currY - prevY * currX;
        const verticalDelta = -moveDy * 0.25;
        const angularDelta = cross * 0.018;
        const combinedStep = angularDelta + verticalDelta;
        if (Math.abs(combinedStep) >= 0.45) {
          const stepTurns =
            combinedStep > 0
              ? Math.max(1, Math.round(combinedStep))
              : -Math.max(1, Math.round(Math.abs(combinedStep)));
          if (isPriSpool) {
            if (
              simRef.current.experimentMode === 'self' ||
              simRef.current.experimentMode === 'selfFactor'
            ) {
              handleSelfTurnsNChange(simRef.current.selfTurnsN + stepTurns * 2);
            } else {
              handlePrimaryTurnsChange(simRef.current.primaryTurns + stepTurns);
            }
          } else {
            handleSecondaryTurnsChange(simRef.current.secondaryTurns + stepTurns);
          }
        }
        return;
      }

      if (activeDragRole === 'distance') {
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;
        const clampedX = Math.max(-4.3, Math.min(-1.1, hitPoint.x));
        const nextDist = 0.18 + ((clampedX - -1.1) / (-4.3 - -1.1)) * 0.82;
        handleDistanceChange(nextDist);
        return;
      }

      if (activeDragRole === 'rheostat') {
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;
        const clampedX = Math.max(-0.7, Math.min(1.0, hitPoint.x));
        const pct = Math.round(((clampedX - -0.7) / 1.7) * 100);
        handleRheostatChange(pct);
        return;
      }

      if (activeDragRole === 'bulb') {
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        if (!raycaster.ray.intersectPlane(bulbDragPlane, hitPoint)) return;
        bulbDragPos.set(
          Math.max(-8.1, Math.min(-2.1, hitPoint.x)),
          0.08,
          Math.max(-3.1, Math.min(3.5, hitPoint.z))
        );
        return;
      }

      if (activeDragRole === 'galvanometer') {
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        if (!raycaster.ray.intersectPlane(galvoDragPlane, hitPoint)) return;
        galvoDragPos.set(
          Math.max(-8.1, Math.min(-2.1, hitPoint.x)),
          0.95,
          Math.max(-3.1, Math.min(3.5, hitPoint.z))
        );
        return;
      }

      if (activeDragRole === 'cameraOrbit') {
        spherical.theta -= moveDx * 0.0065;
        spherical.phi -= moveDy * 0.0065;
        updateCameraFromSpherical();
      }
    };

    const handlePointerUp = (e) => {
      const wasDraggingBulb = activeDragRole === 'bulb';
      const wasDraggingGalvo = activeDragRole === 'galvanometer';

      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        twoFingerState.active = false;
      }

      if (wasDraggingBulb) {
        const distToGalvoSlot = Math.hypot(
          bulbDragPos.x - GALVO_ACTIVE_POS.x,
          bulbDragPos.z - GALVO_ACTIVE_POS.z
        );
        if (distToGalvoSlot <= 2.35) {
          handleSetSecondaryLoad('bulb');
          bulbDragPos.copy(BULB_SLOT_POS);
          galvoDragPos.copy(GALVO_STOWED_POS);
        } else {
          if (simRef.current.secondaryLoad === 'bulb') {
            handleSetSecondaryLoad('galvanometer');
          }
          bulbDragPos.copy(BULB_PARK_POS);
          galvoDragPos.copy(GALVO_ACTIVE_POS);
        }
      } else if (wasDraggingGalvo) {
        const distFromSlot = Math.hypot(
          galvoDragPos.x - GALVO_ACTIVE_POS.x,
          galvoDragPos.z - GALVO_ACTIVE_POS.z
        );
        const totalDragDist = Math.hypot(
          e.clientX - pointerDownScreenPos.x,
          e.clientY - pointerDownScreenPos.y
        );
        if (simRef.current.secondaryLoad === 'bulb' && distFromSlot <= 2.15) {
          handleSetSecondaryLoad('galvanometer');
          bulbDragPos.copy(BULB_PARK_POS);
          galvoDragPos.copy(GALVO_ACTIVE_POS);
        } else if (simRef.current.secondaryLoad !== 'bulb' && totalDragDist <= 6) {
          galvoDragPos.copy(GALVO_ACTIVE_POS);
        }
      }

      if (activePointers.size === 0) {
        activeDragRole = null;
        setActiveTouchTarget(null);
      }
    };

    const handleWheel = (e) => {
      e.preventDefault();
      spherical.radius += e.deltaY * 0.004;
      updateCameraFromSpherical();
    };

    const domEl = renderer.domElement;
    domEl.style.touchAction = 'none';
    domEl.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    domEl.addEventListener('wheel', handleWheel, { passive: false });

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth || window.innerWidth);
      const h = Math.max(320, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    registerChange(
      { switchClosed: true },
      'غلق الدائرة الابتدائية: نمو الفيض يولّد EMF عكسية تقاوم الزيادة',
      'opposite'
    );

    let animId = 0;
    let lastTime = performance.now();
    let lastRenderedPriTurns = -1;
    let lastRenderedSecTurns = -1;

    const animate = (now) => {
      animId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const snap = computePhysicsSnapshot(simRef.current);

      const isSelfFactorMode = simRef.current.experimentMode === 'selfFactor';
      const isSelfMode = simRef.current.experimentMode === 'self';
      const isSingleCoilView = isSelfMode || isSelfFactorMode;
      const isDynamoMode = simRef.current.experimentMode === 'dynamo';
      dynamoRig.root.visible = isDynamoMode;
      
      if (isSelfFactorMode) {
        simRef.current.smoothedEmf = 0;
        simRef.current.selfEmf = 0;
        simRef.current.inducedDeltaGlow = 0;
        simRef.current.fluorescentFlash = 0;
        simRef.current.galvoAngle = 0;
        needlePivot.rotation.z = 0;
        audioRef.current?.updateEmfHum(0);
      }

      const targetRenderedPriTurns = isSingleCoilView
        ? simRef.current.selfTurnsN
        : simRef.current.primaryTurns;

      if (targetRenderedPriTurns !== lastRenderedPriTurns) {
        lastRenderedPriTurns = targetRenderedPriTurns;
        rebuildPrimaryTurnsVisual(lastRenderedPriTurns);
      }
      if (simRef.current.secondaryTurns !== lastRenderedSecTurns) {
        lastRenderedSecTurns = simRef.current.secondaryTurns;
        rebuildSecondaryTurnsVisual(lastRenderedSecTurns);
      }
      primarySpool.windingsGroup.rotation.x += (targetRenderedPriTurns - 11) * 0.008;
      secondarySpool.windingsGroup.rotation.x += (simRef.current.secondaryTurns - 11) * 0.008;

      const targetSecX = -1.1 - (simRef.current.distance - 0.18) * 3.2;
      secondaryGroup.position.x +=
        (targetSecX - secondaryGroup.position.x) * Math.min(1, dt * 10);

      const targetCoreTargetX = simRef.current.ironCore
        ? (primaryGroup.position.x + secondaryGroup.position.x) * 0.5
        : 4.8;
      ironCoreMesh.position.x +=
        (targetCoreTargetX - ironCoreMesh.position.x) * Math.min(1, dt * 7);

      const targetBladeAngle = simRef.current.switchClosed ? 0 : 0.62;
      swBladePivot.rotation.z +=
        (targetBladeAngle - swBladePivot.rotation.z) * Math.min(1, dt * 14);

      const sliderX = -0.7 + (simRef.current.rheostat / 100) * 1.7;
      rheoSlider.position.x += (sliderX - rheoSlider.position.x) * Math.min(1, dt * 14);

      const isBulbActive = simRef.current.secondaryLoad === 'bulb';
      const isOpposite = simRef.current.latchedSecondarySign === 'opposite';

      const targetScaleX = isSingleCoilView
        ? 0.65 + ((simRef.current.selfLengthCm - 5) / 55) * 1.45
        : 1.0;
      const targetScaleYZ = isSingleCoilView
        ? 0.78 + ((simRef.current.selfAreaCm2 - 5) / 20) * 0.52
        : 1.0;
      primaryGroup.scale.x += (targetScaleX - primaryGroup.scale.x) * Math.min(1, dt * 10);
      primaryGroup.scale.y += (targetScaleYZ - primaryGroup.scale.y) * Math.min(1, dt * 10);
      primaryGroup.scale.z += (targetScaleYZ - primaryGroup.scale.z) * Math.min(1, dt * 10);
      primaryGroup.position.y = 1.05 + (primaryGroup.scale.y - 1) * 0.88;

            primaryGroup.visible = !isDynamoMode;
      batteryGroup.visible = !isDynamoMode;
      rheostatGroup.visible = !isDynamoMode;
      switchGroup.visible = !isDynamoMode;
      selfFluorescentGroup.visible = !isDynamoMode && isSelfMode;
      secondaryGroup.visible = !isDynamoMode && !isSingleCoilView;
      secondarySpool.spoolGroup.visible = !isDynamoMode && !isSingleCoilView;
      secWireGroup.visible = !isDynamoMode && !isSingleCoilView;
      galvoGroup.visible = !isDynamoMode && !isSingleCoilView;
      bulbGroup.visible = !isDynamoMode && !isSingleCoilView;

      if (isSingleCoilView) {
        dropZoneRing.material.opacity = 0;
      }

      simRef.current.fluorescentFlash *= Math.exp(-dt * 2.6);
      const flashVal = isSelfMode ? simRef.current.fluorescentFlash : 0;
      fluorescentTubeMat.color.set(flashVal > 0.08 ? '#ffffff' : '#e2e8f0');
      fluorescentTubeMat.emissive.set(flashVal > 0.25 ? '#e0f2fe' : '#38bdf8');
      fluorescentTubeMat.emissiveIntensity = 0.05 + flashVal * 6.5;
      fluorescentPointLight.intensity = flashVal * 11.5;

      const distFromWireSlot = galvoGroup.position.distanceTo(GALVO_ACTIVE_POS);
      const isGalvoConnectedToWires =
        !isSingleCoilView && simRef.current.secondaryLoad !== 'bulb' && distFromWireSlot <= 0.45;
      const hasSecondaryWireLoad = !isSingleCoilView && (isBulbActive || isGalvoConnectedToWires);
      const primaryEngaged = isSelfFactorMode ? false : simRef.current.switchClosed;
      const effectiveSnap = primaryEngaged
        ? snap
        : {
            currentRatio: 0,
            mutualM: 0,
            fluxStrength: 0,
          };
      const secondarySnap = hasSecondaryWireLoad
        ? effectiveSnap
        : {
            currentRatio: 0,
            mutualM: 0,
            fluxStrength: 0,
          };

      if (activeDragRole === 'galvanometer') {
        galvoGroup.position.lerp(galvoDragPos, Math.min(1, dt * 16));
      } else {
        const targetGalvoPos =
          simRef.current.secondaryLoad === 'bulb' ? GALVO_STOWED_POS : galvoDragPos;
        galvoGroup.position.lerp(targetGalvoPos, Math.min(1, dt * 8));
      }

      if (activeDragRole === 'bulb') {
        bulbGroup.position.lerp(bulbDragPos, Math.min(1, dt * 16));
        dropZoneRing.material.opacity = isSelfMode ? 0 : 0.78 + Math.sin(now * 0.01) * 0.2;
      } else {
        const targetBulbPos = isBulbActive ? BULB_SLOT_POS : BULB_PARK_POS;
        bulbGroup.position.lerp(targetBulbPos, Math.min(1, dt * 9));
        dropZoneRing.material.opacity *= Math.exp(-dt * 10);
      }

      const activeWireTarget = isBulbActive ? bulbGroup.position : galvoGroup.position;
      rebuildSecondaryWires(activeWireTarget, isBulbActive, secondaryGroup.position.x);

      secondaryBlueArrows.forEach((sp, idx) => {
        sp.visible = !isSelfMode && isBulbActive;
        sp.material.rotation = simRef.current.batteryArrowUp ? 0 : Math.PI;
        const blinkWave = 0.62 + 0.38 * Math.sin(now * 0.009 - idx * 0.85);
        sp.material.opacity = Math.max(0.25, Math.min(1, blinkWave));
        sp.scale.set(0.24, 0.24, 1);
        sp.position.y = 0.28;
      });

      batteryWireDots.forEach((d, idx) => {
        d.mesh.visible = !isSelfMode && isBulbActive;
        if (!d.mesh.visible) return;
        const useCurveA = idx % 2 === 0;
        const curve = useCurveA ? wireCurveA : wireCurveB;
        if (!curve) return;
        const t = 1 - ((d.phase + now * 0.00024) % 1);
        const pt = curve.getPointAt(Math.max(0, Math.min(1, t)));
        d.mesh.position.copy(pt).add(new THREE.Vector3(0, 0.055, 0));
        const pulse = 0.55 + 0.45 * Math.sin(now * 0.009 - idx * 0.7);
        d.mesh.scale.setScalar(0.68 + pulse * 0.48);
        batteryDotMat.opacity = pulse;
      });

      secondaryYellowArrows.forEach((sp, idx) => {
        sp.visible = hasSecondaryWireLoad;
        if (!hasSecondaryWireLoad) return;
        sp.material.rotation = isOpposite ? Math.PI : 0;
        const oscillation = Math.sin(now * 0.0065 + idx * 0.65) * 0.14;
        sp.scale.set(
          0.42 * (1.12 + secondarySnap.currentRatio * 0.25),
          0.42 * (1.12 + secondarySnap.currentRatio * 0.25),
          1
        );
        sp.position.y = (isBulbActive ? -0.08 : 0.12) + oscillation;
      });

      sLeftPoleSprite.visible = hasSecondaryWireLoad;
      sRightPoleSprite.visible = hasSecondaryWireLoad;
      sLeftPoleSprite.material.map = isOpposite ? southTex : northTex;
      sRightPoleSprite.material.map = isOpposite ? northTex : southTex;

      const primaryScale = primaryEngaged ? 1.12 + effectiveSnap.currentRatio * 0.25 : 0.96;
      primaryArrows.forEach((sp, idx) => {
        sp.visible = primaryEngaged;
        if (!primaryEngaged) return;
        sp.scale.set(0.42 * primaryScale, 0.42 * primaryScale, 1);
        sp.position.y = 0.12 + Math.sin(now * 0.005 + idx * 0.7) * 0.05;
      });
      pNorthSprite.visible = primaryEngaged;
      pSouthSprite.visible = primaryEngaged;

      const activeFlux = primaryEngaged ? Math.max(0.15, effectiveSnap.fluxStrength) : 0;
      fluxParticles.forEach((p) => {
        p.phase = (p.phase + dt * (0.28 + activeFlux * 0.55)) % 1;
        const startX = primaryGroup.position.x - 0.9;
        const endX = isSelfMode
          ? primaryGroup.position.x + 1.1
          : secondaryGroup.position.x - 1.1;
        const x = startX + (endX - startX) * p.phase;
        const laneOffsetY = (p.lane - 1) * 0.26;
        const laneOffsetZ = (p.lane % 2 === 0 ? 1 : -1) * 0.14;
        const y = 1.05 + laneOffsetY + Math.sin(p.phase * Math.PI * 2 + p.lane) * 0.12;
        const z = -0.2 + laneOffsetZ;
        p.mesh.position.set(x, y, z);
        p.mesh.visible = primaryEngaged;
      });

      if (isSelfMode) {
        simRef.current.selfEmf *= Math.exp(-dt * 2.2);
        simRef.current.smoothedEmf = 0;
        simRef.current.inducedDeltaGlow = 0;
      } else if (!hasSecondaryWireLoad) {
        simRef.current.smoothedEmf = 0;
        simRef.current.inducedDeltaGlow = 0;
      } else {
        simRef.current.smoothedEmf *= Math.exp(-dt * 2.1);
        simRef.current.inducedDeltaGlow *= Math.exp(-dt * 1.65);
      }
      const liveEmf = isSelfFactorMode
        ? 0
        : isSelfMode
        ? simRef.current.selfEmf
        : hasSecondaryWireLoad
        ? simRef.current.smoothedEmf
        : 0;
      const deltaPulse = isBulbActive ? simRef.current.inducedDeltaGlow : 0;

      const effectiveGalvoEmf = isSelfFactorMode ? 0 : isGalvoConnectedToWires ? liveEmf : 0;
      const targetNeedleAngle = isSelfFactorMode
        ? 0
        : Math.max(-0.52, Math.min(0.52, -(effectiveGalvoEmf / 14) * 0.5));
      simRef.current.galvoAngle +=
        (targetNeedleAngle - simRef.current.galvoAngle) * Math.min(1, dt * 9);
      needlePivot.rotation.z = simRef.current.galvoAngle;

      const steadyMediumGlow = 0.48;
      const targetGlow = isBulbActive
        ? Math.max(0.05, Math.min(1.25, steadyMediumGlow + deltaPulse))
        : steadyMediumGlow;
      simRef.current.bulbGlow +=
        (targetGlow - simRef.current.bulbGlow) * Math.min(1, dt * 11);
      const glow = simRef.current.bulbGlow;
      const isBoosting = deltaPulse > 0.02;
      const isDimming = deltaPulse < -0.02;

      bulbGlassMat.color.set(isBoosting ? '#fff7ed' : isDimming ? '#94a3b8' : '#fffbeb');
      bulbGlassMat.emissive.set(isBoosting ? '#ffaa00' : isDimming ? '#7c2d12' : '#ff9800');
      bulbGlassMat.emissiveIntensity = glow * (isBoosting ? 1.75 : isDimming ? 0.95 : 1.35);
      bulbGlowLight.intensity = glow * (isBoosting ? 2.4 : isDimming ? 0.7 : 1.4);

      filamentMat.color.set(isBoosting ? '#ffffff' : isDimming ? '#9a3412' : '#fde68a');
      filamentMat.emissive.set(isBoosting ? '#ffbe0b' : isDimming ? '#9a3412' : '#ff6d00');
      audioRef.current?.updateEmfHum(
        isSelfFactorMode ? 0 : isSelfMode ? flashVal * 12 : effectiveGalvoEmf
      );

      const currentFluxLabel = isSelfFactorMode
        ? 'دراسة العوامل المؤثرة على معامل الحث الذاتي (L) دون دائرة جلفانومتر'
        : isSelfMode
        ? flashVal > 0.12
          ? `وميض ساطع لمصباح الفلورسنت! EMF طردية ≈ +${Math.round(liveEmf)}V`
          : simRef.current.switchClosed
          ? 'الدائرة الابتدائية مغلقة (تيار مستمر — مصباح الفلورسنت منطفئ)'
          : 'الدائرة الابتدائية مفتوحة (افتح بعد الغلق لرؤية وميض الفلورسنت)'
        : !hasSecondaryWireLoad
        ? 'الملف الثانوي بلا حمل (تصفير مؤشر الثانوي)'
        : simRef.current.secondaryLoad === 'bulb'
        ? Math.abs(deltaPulse) > 0.04
          ? deltaPulse > 0
            ? 'تزداد إضاءة المصباح لحظياً'
            : 'تقل إضاءة المصباح لحظياً'
          : 'إضاءة متوسطة ثابتة (تيار البطارية الصغيرة)'
        : simRef.current.latchedSecondarySign === 'opposite'
        ? 'نمو الفيض / زيادة الفيض (dΦ/dt > 0)'
        : 'انهيار الفيض / نقصان الفيض (dΦ/dt < 0)';

      const currentBadgeLabel = isSelfMode
        ? flashVal > 0.12
          ? 'الحث الذاتي: انهيار سريع للفيض يولّد EMF طردية كبيرة تضيء الفلورسنت لحظياً'
          : 'الحث الذاتي للملف الابتدائي: مصباح فلورسنت (180V) متصل على التوازي'
        : simRef.current.latchedSecondarySign === 'opposite'
        ? 'EMF عكسية • تقاوم زيادة الفيض وتُكوّن قطباً مشابهاً (S يسار • N يمين)'
        : 'EMF طردية • تقاوم نقصان الفيض وتُكوّن قطباً مخالفاً (N يسار • S يمين)';

      const liveSelfL = computeSelfInductanceHenrys({
        turnsN: simRef.current.selfTurnsN,
        lengthCm: simRef.current.selfLengthCm,
        areaCm2: simRef.current.selfAreaCm2,
        ironCore: simRef.current.ironCore,
      });
      if (isDynamoMode) {
        const dSnap = dynamoRig.update(dt, simRef.current);
        if (now - lastBoardUpdateMs >= 90) {
          lastBoardUpdateMs = now;
          lastBoardSignature = 'dynamo-active';
          const dTex = createDynamoBoardTexture(dSnap);
          if (boardScreen.material.map) boardScreen.material.map.dispose();
          boardScreen.material.map = dTex;
        
              if (isDynamoMode) {
        const dSnap = dynamoRig.update(dt, simRef.current);
        if (now - lastBoardUpdateMs >= 90) {
          lastBoardUpdateMs = now;
          lastBoardSignature = 'dynamo-active';
          const dTex = createDynamoBoardTexture(dSnap);
          if (boardScreen.material.map) boardScreen.material.map.dispose();
          boardScreen.material.map = dTex;
          boardScreen.material.needsUpdate = true;
        }
      } else {
                
      syncWallChalkboard({
        emf2Val: liveEmf,
        selfLVal: liveSelfL,
        fluxText: currentFluxLabel,
        badgeText: currentBadgeLabel,
        modeText: isSelfMode
          ? flashVal > 0.12 || !simRef.current.switchClosed
            ? 'forward'
            : 'reverse'
          : simRef.current.latchedSecondarySign === 'opposite'
          ? 'reverse'
          : 'forward',
        actionStr: simRef.current.latchedAction,
        pTurns: simRef.current.primaryTurns,
        sTurns: simRef.current.secondaryTurns,
        isSelfModeFlag: isSelfMode,
        isSelfFactorFlag: isSelfFactorMode,
        activeFactorFlag: simRef.current.activeSelfFactor,
        sTurnsN: simRef.current.selfTurnsN,
        sLengthCm: simRef.current.selfLengthCm,
        sAreaCm2: simRef.current.selfAreaCm2,
        ironCoreFlag: simRef.current.ironCore,
        isSwitchClosedFlag: simRef.current.switchClosed,
        flashValFlag: flashVal,
        nowMs: now,
      });
              }
          
      renderer.render(scene, camera);
    };

    animId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(animId);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      domEl.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      disposeSceneResources(scene);
      renderer.dispose();
    };
  }, [
    handleToggleSwitch,
    handleDistanceChange,
    handleRheostatChange,
    handlePrimaryTurnsChange,
    handleSecondaryTurnsChange,
    handleSelfTurnsNChange,
    handleSelfLengthChange,
    handleSelfAreaChange,
    handleToggleIronCore,
    handleSetSecondaryLoad,
    registerChange,
  ]);

  return (
    <div
      dir="rtl"
      className="relative w-full h-screen overflow-hidden bg-stone-900 text-white select-none font-sans"
    >
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 w-[95%] max-w-4xl flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className="px-3.5 py-1.5 rounded-xl bg-slate-950/75 hover:bg-slate-900/85 backdrop-blur-md border border-white/15 text-xs font-bold transition shadow-lg"
          >
            {muted ? 'تشغيل الصوت' : 'كتم الصوت'}
          </button>
          <button
            type="button"
            onClick={handleToggleExperimentMode}
            className={`px-3.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-extrabold transition shadow-lg ${
              experimentMode === 'self'
                ? 'bg-cyan-500/30 hover:bg-cyan-500/40 border-cyan-300/60 text-cyan-100'
                : 'bg-indigo-500/25 hover:bg-indigo-500/35 border-indigo-400/50 text-indigo-100'
            }`}
          >
            {experimentMode === 'self'
              ? 'التبديل إلى الحث المتبادل'
              : 'الحث الذاتي (مصباح الفلورسنت)'}
          </button>
          <button
            type="button"
            onClick={handleSelectSelfFactorMode}
            className={`px-3.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-extrabold transition shadow-lg ${
              experimentMode === 'selfFactor'
                ? 'bg-yellow-500/35 hover:bg-yellow-500/45 border-yellow-300/70 text-yellow-100'
                : 'bg-yellow-500/15 hover:bg-yellow-500/25 border-yellow-400/40 text-yellow-200'
            }`}
          >
            معامل الحث الذاتي (L)          </button>
          
                    <button
            type="button"
            onClick={handleSelectDynamoMode}
            className={`px-3.5 py-1.5 rounded-xl backdrop-blur-md border text-xs font-extrabold transition cursor-pointer ${
              experimentMode === 'dynamo'
                ? 'bg-emerald-500/35 hover:bg-emerald-500/45 border-emerald-300/70 text-emerald-100'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
            }`}
          >
            الدينامو (المولد الكهربائي)
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedOptionIdx(null);
              setAnswerChecked(false);
              setShowPredictModal(true);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-amber-500/25 hover:bg-amber-500/35 backdrop-blur-md border border-amber-400/50 text-amber-200 text-xs font-bold transition shadow-lg"
          >
            أسئلة قبل التنفيذ
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {experimentMode === 'mutual' && secondaryLoad === 'bulb' && (
            <button
              type="button"
              onClick={() => handleSetSecondaryLoad('galvanometer')}
              className="px-3 py-1.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 backdrop-blur-md border border-sky-400/40 text-sky-200 text-xs font-bold transition shadow-lg"
            >
              إعادة الجلفانومتر
            </button>
          )}
          {activeTouchTarget && (
            <span className="px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-amber-400/30 text-amber-300 text-xs font-bold shadow-lg">
              {activeTouchTarget === 'distance'
                ? 'المسافة'
                : activeTouchTarget === 'rheostat'
                ? 'الريوستات'
                : activeTouchTarget === 'bulb'
                ? 'سحب وحدة المصباح'
                : activeTouchTarget === 'primarySpool'
                ? 'لفات الابتدائي'
                : activeTouchTarget === 'secondarySpool'
                ? 'لفات الثانوي'
                : activeTouchTarget === 'primaryLength'
                ? 'طول الملف (l)'
                : activeTouchTarget === 'primaryArea'
                ? 'مساحة وجه الملف (A)'
                : 'سحب الجلفانومتر'}
            </span>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[95%] max-w-4xl">
                {experimentMode === 'dynamo' ? (
          <div className="pointer-events-auto rounded-2xl bg-slate-950/80 backdrop-blur-md border border-emerald-400/30 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shadow-2xl">
            <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
              <div className="flex justify-between text-xs font-bold text-emerald-200">
                <span>تردد الدوران (f)</span>
                <span>{dynamoFreq.toFixed(1)} Hz</span>
              </div>
              <input
                type="range"
                min="0.4"
                max="3.0"
                step="0.2"
                value={dynamoFreq}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setDynamoFreq(v);
                  simRef.current.dynamoFreq = v;
                }}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
              <div className="flex justify-between text-xs font-bold text-amber-200">
                <span>عدد لفات الملف (N)</span>
                <span>{dynamoTurns} لفة</span>
              </div>
              <input
                type="range"
                min="50"
                max="300"
                step="10"
                value={dynamoTurns}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setDynamoTurns(v);
                  simRef.current.dynamoTurns = v;
                }}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !dynamoRectified;
                setDynamoRectified(next);
                simRef.current.dynamoRectified = next;
                audioRef.current?.playSwitch(next);
              }}
              className={`rounded-xl p-2.5 border text-xs font-extrabold transition cursor-pointer ${
                dynamoRectified
                  ? 'bg-amber-500/30 border-amber-300/60 text-amber-100'
                  : 'bg-sky-500/20 border-sky-300/40 text-sky-100'
              }`}
            >
              {dynamoRectified ? 'المبدّل: أسطوانة مشقوقة (موحد الاتجاه)' : 'المبدّل: حلقتان منزلقان (تيار متردد)'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !dynamoPaused;
                setDynamoPaused(next);
                simRef.current.dynamoPaused = next;
              }}
              className="rounded-xl p-2.5 border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-extrabold text-white transition cursor-pointer"
            >
              {dynamoPaused ? '▶️ استئناف دوران الملف' : '⏸️ إيقاف لحظي لفحص الزاوية'}
            </button>
          </div>
        ) : null}

        {experimentMode === 'selfFactor' ? (
          <div className="pointer-events-auto rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/15 p-3 sm:p-4 shadow-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
            <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
              <div className="flex justify-between text-xs font-bold text-cyan-200">
                <span>عدد اللفات (N)</span>
                <span>{selfTurnsN} لفة</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="1"
                value={selfTurnsN}
                onChange={(e) => handleSelfTurnsNChange(e.target.value)}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
              <div className="flex justify-between text-xs font-bold text-sky-200">
                <span>طول الملف (l)</span>
                <span>{selfLengthCm} سم</span>
              </div>
              <input
                type="range"
                min="5"
                max="60"
                step="0.5"
                value={selfLengthCm}
                onChange={(e) => handleSelfLengthChange(e.target.value)}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
              <div className="flex justify-between text-xs font-bold text-emerald-200">
                <span>مساحة الوجه (A)</span>
                <span>{selfAreaCm2} سم²</span>
              </div>
              <input
                type="range"
                min="5"
                max="25"
                step="0.5"
                value={selfAreaCm2}
                onChange={(e) => handleSelfAreaChange(e.target.value)}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleToggleIronCore}
              className={`h-full min-h-[54px] rounded-xl px-3 py-2 font-extrabold text-xs sm:text-sm border transition shadow-lg ${
                ironCore
                  ? 'bg-amber-500/30 hover:bg-amber-500/40 border-amber-300/60 text-amber-100'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-slate-100'
              }`}
            >
              {ironCore ? 'إخراج قلب الحديد المطاوع (μ)' : 'إدخال قلب الحديد المطاوع (μ)'}
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/15 p-3 sm:p-4 shadow-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
            {experimentMode === 'self' ? (
              <div className="flex flex-col gap-1.5 bg-white/5 rounded-xl p-2.5 border border-white/10">
                <div className="flex justify-between text-[11px] font-bold text-cyan-200">
                  <span>عدد اللفات (N)</span>
                  <span>{selfTurnsN} لفة</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="100"
                  step="1"
                  value={selfTurnsN}
                  onChange={(e) => handleSelfTurnsNChange(e.target.value)}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-bold text-sky-200">
                  <span>طول الملف (l)</span>
                  <span>{selfLengthCm} سم</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="60"
                  step="0.5"
                  value={selfLengthCm}
                  onChange={(e) => handleSelfLengthChange(e.target.value)}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-bold text-emerald-200">
                  <span>مساحة المقطع (A)</span>
                  <span>{selfAreaCm2} سم²</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="25"
                  step="0.5"
                  value={selfAreaCm2}
                  onChange={(e) => handleSelfAreaChange(e.target.value)}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
                <div className="flex justify-between text-xs font-bold text-sky-200">
                  <span>مسافة الثانوي</span>
                  <span>{Math.round(distance * 100)} سم</span>
                </div>
                <input
                  type="range"
                  min="0.18"
                  max="1.0"
                  step="0.02"
                  value={distance}
                  onChange={(e) => handleDistanceChange(e.target.value)}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            )}

            <div className="flex flex-col gap-1 bg-white/5 rounded-xl p-2.5 border border-white/10">
              <div className="flex items-center justify-between text-xs font-bold text-amber-200">
                <span>الريوستات ({rheostat}%)</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRheostatChange(rheostat - 10)}
                    className="w-6 h-6 rounded-lg bg-white/15 hover:bg-white/25 font-extrabold text-sm flex items-center justify-center"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRheostatChange(rheostat + 10)}
                    className="w-6 h-6 rounded-lg bg-white/15 hover:bg-white/25 font-extrabold text-sm flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={rheostat}
                onChange={(e) => handleRheostatChange(e.target.value)}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleToggleSwitch}
              className={`h-full min-h-[54px] rounded-xl px-3 py-2 font-extrabold text-xs sm:text-sm border transition shadow-lg ${
                switchClosed
                  ? 'bg-emerald-500/25 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-100'
                  : 'bg-rose-500/25 hover:bg-rose-500/35 border-rose-400/50 text-rose-100'
              }`}
            >
              {switchClosed ? 'المفتاح مغلق (إغلاق/فتح)' : 'المفتاح مفتوح (غلق المفتاح)'}
            </button>

            <button
              type="button"
              onClick={handleToggleIronCore}
              className={`h-full min-h-[54px] rounded-xl px-3 py-2 font-extrabold text-xs sm:text-sm border transition shadow-lg ${
                ironCore
                  ? 'bg-amber-500/30 hover:bg-amber-500/40 border-amber-300/60 text-amber-100'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-slate-100'
              }`}
            >
              {ironCore ? 'إخراج قلب الحديد المطاوع' : 'إدخال قلب الحديد المطاوع'}
            </button>
          </div>
        )}
      </div>

      {showPredictModal && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900/95 border border-amber-400/35 p-5 sm:p-6 shadow-2xl text-right">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold">
                {activeQuestion.title} ({currentQuestionIdx + 1}/{predictQuestions.length})
              </span>
              <button
                type="button"
                onClick={() => setShowPredictModal(false)}
                className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 transition"
              >
                جرب مباشرة
              </button>
            </div>

            <h3 className="text-base sm:text-lg font-extrabold text-white leading-relaxed mb-4">
              {activeQuestion.question}
            </h3>

            <div className="flex flex-col gap-2.5 mb-4">
              {activeQuestion.options.map((opt, idx) => {
                const isSelected = selectedOptionIdx === idx;
                const isCorrect = idx === activeQuestion.correctIndex;
                let styleClass =
                  'bg-white/5 hover:bg-white/15 border-white/15 text-slate-100';
                if (answerChecked && isSelected && isCorrect) {
                  styleClass = 'bg-emerald-500/25 border-emerald-400 text-emerald-100';
                } else if (answerChecked && isSelected && !isCorrect) {
                  styleClass = 'bg-rose-500/25 border-rose-400 text-rose-100';
                } else if (isSelected) {
                  styleClass = 'bg-amber-500/25 border-amber-400 text-amber-100';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSelectedOptionIdx(idx);
                      setAnswerChecked(false);
                    }}
                    className={`w-full text-right px-4 py-3 rounded-xl border text-xs sm:text-sm font-bold transition ${styleClass}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {answerChecked && (
              <div
                className={`rounded-xl p-3 mb-4 text-xs sm:text-sm font-bold border ${
                  selectedOptionIdx === activeQuestion.correctIndex
                    ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-200'
                    : 'bg-rose-950/70 border-rose-400/40 text-rose-200'
                }`}
              >
                {selectedOptionIdx === activeQuestion.correctIndex
                  ? 'إجابة ممتازة! توقعك صحيح، يمكنك الآن تجربة الحالة بنفسك في المحاكاة.'
                  : `توقعك يحتاج مراجعة: ${activeQuestion.hint}`}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedOptionIdx === null}
                  onClick={() => setAnswerChecked(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs sm:text-sm transition"
                >
                  تحقق من إجابتي
                </button>
                <button
                  type="button"
                  onClick={() => setShowPredictModal(false)}
                  className="px-4 py-2 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/40 text-sky-100 font-bold text-xs sm:text-sm transition"
                >
                  اذهب للتجربة الآن
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCurrentQuestionIdx((prev) => (prev + 1) % predictQuestions.length);
                  setSelectedOptionIdx(null);
                  setAnswerChecked(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-slate-200 transition"
              >
                السؤال التالي
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StudioErrorBoundary>
      <MutualInductanceStudioInner />
    </StudioErrorBoundary>
  );
}

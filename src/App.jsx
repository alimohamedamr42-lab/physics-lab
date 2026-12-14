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
  }updateEmfHum(emfValue) {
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
}function createArrowTexture(fillColor, strokeColor) {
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
}function createTerminalSignTexture(symbolText, bgHex, borderHex) {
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
}        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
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
        ctx.stroke();        'لا تتولد أي EMF مستحثة إطلاقاً',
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
        'عند إدخال قلب من الحديد المطاوع داخل الملفين والتیار مغلق، ما الذي يحدث لتركيز الفيض والـ EMF العكسية؟',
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
              emfMode: 'reverse',
      actionText: 'حالة البداية: غلق الدائرة الابتدائية وتولّد EMF عكسية تقاوم نمو الفيض',
      primaryTurnsCount: simRef.current.primaryTurns,
      secondaryTurnsCount: simRef.current.secondaryTurns,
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

    let lastBoardSignature = '';
    let lastBoardUpdateMs = 0;
    const syncWallChalkboard = ({
      emf2Val,
      fluxText,
      badgeText,
      modeText,
      actionStr,
      pTurns,
      sTurns,
      isSelfModeFlag = false,
      isSwitchClosedFlag = true,
      flashValFlag = 0,
      nowMs = 0,
    }) => {
      const roundedEmf = Number(emf2Val).toFixed(1);
      const flashBucket = flashValFlag > 0.12 ? 'flash' : 'idle';
      const sig = `${roundedEmf}|${fluxText}|${badgeText}|${modeText}|${actionStr}|${pTurns}|${sTurns}|${isSelfModeFlag}|${isSwitchClosedFlag}|${flashBucket}`;
      if (sig === lastBoardSignature || nowMs - lastBoardUpdateMs < 140) return;
      lastBoardSignature = sig;
      lastBoardUpdateMs = nowMs;

      const nextTex = createChalkboardTexture({
        emf2Value: Number(emf2Val),
        fluxLabel: fluxText,
        emfBadgeLabel: badgeText,
        emfMode: modeText,
        actionText: actionStr,
        primaryTurnsCount: pTurns,
        secondaryTurnsCount: sTurns,
        isSelfInductanceMode: isSelfModeFlag,
        switchClosed: isSwitchClosedFlag,
        flashIntensity: flashValFlag,
      });
      const prevMap = chalkboardMat.map;
      chalkboardMat.map = nextTex;
      chalkboardMat.needsUpdate = true;
      if (prevMap && prevMap !== initialBoardTex) {
        prevMap.dispose();
      }
    };
    const negPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.26, 16),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.3, metalness: 0.7 })
    );
    negPost.position.set(0.42, 0.72, 0);
    batteryGroup.add(negPost);

    // Knife Switch (clickable/tappable)
    const switchGroup = new THREE.Group();
    switchGroup.position.set(2.35, 0.16, 2.35);
    scene.add(switchGroup);

    const swBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.85), darkRubberMat);
    swBase.castShadow = true;
    swBase.receiveShadow = true;
    switchGroup.add(swBase);

    const swPivotPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 16), brassMat);
    swPivotPost.position.set(-0.42, 0.22, 0);
    switchGroup.add(swPivotPost);

    const swContactPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 16), brassMat);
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

    // Rheostat (draggable slider along X)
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

    const rheoRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.85, 16), chromeMat);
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
    });        sp.position.y = 0.12 + Math.sin(now * 0.005 + idx * 0.7) * 0.05;
      });
      pNorthSprite.visible = primaryEngaged;
      pSouthSprite.visible = primaryEngaged;

      // Flux streams remain active when primary switch is closed
      const activeFlux = primaryEngaged ? Math.max(0.15, effectiveSnap.fluxStrength) : 0;
      fluxParticles.forEach((p) => {
        p.phase = (p.phase + dt * (0.28 + activeFlux * 0.55)) % 1;
        const startX = primaryGroup.position.x - 0.9;
        const endX = isSelfMode ? primaryGroup.position.x + 1.1 : secondaryGroup.position.x - 1.1;
        const x = startX + (endX - startX) * p.phase;
        const laneOffsetY = (p.lane - 1) * 0.26;
        const laneOffsetZ = ((p.lane % 2 === 0 ? 1 : -1) * 0.14);
        const y = 1.05 + laneOffsetY + Math.sin(p.phase * Math.PI * 2 + p.lane) * 0.12;
        const z = -0.2 + laneOffsetZ;
        p.mesh.position.set(x, y, z);
        p.mesh.visible = primaryEngaged;
      });            {ironCore ? 'إخراج قلب الحديد المطاوع' : 'إدخال قلب الحديد المطاوع'}
          </button>
        </div>
      </div>

      {/* Predict Before Experiment Modal */}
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



import * as THREE from 'three';

export const DYNAMO_QUESTIONS = [
  {
    id: 'dynamo-parallel',
    title: 'توقع قبل التجربة — وضع الملف',
    question:
      'عندما يدور ملف الدينامو ويمر بالوضع الموازي لخطوط الفيض المغناطيسي، فإن القوة الدافعة الكهربية المستحثة اللحظية (EMF) تكون:',
    options: [
      'صفر لأن الفيض المغناطيسي الذي يخترق الملف يكون نهاية عظمى',
      'نهاية عظمى لأن معدل قطع خطوط الفيض المغناطيسي يكون أكبر ما يمكن',
      'نصف القيمة العظمى دائماً عند هذا الوضع',
    ],
    correctIndex: 1,
    explanation:
      'إجابة صحيحة! في الوضع الموازي يكون الفيض Φm = 0 لكن معدل التغير (ΔΦm/Δt) ومركبة السرعة العمودية على المجال أكبر ما يمكن، فتتولد EMF عظمى.',
    hint: 'اختبر ذلك في التجربة: شغّل الدينامو ولاحظ لحظة وصول المؤشر لأقصى انحراف عندما يصبح الملف موازياً لخطوط المجال بين N و S.',
  },
  {
    id: 'dynamo-commutator',
    title: 'توقع قبل التجربة — المقوّم المعدني',
    question:
      'عند استبدال الحلقتين المعدنيتين في الدينامو بأسطوانة معدنية مشقوقة إلى نصفين معزولين (مقوّم معدني)، فإن التيار المار في الدائرة الخارجية يصبح:',
    options: [
      'تياراً مستمراً ثابت الشدة والاتجاه تماماً كالبطارية',
      'تياراً موحد الاتجاه متغير الشدة (نبضي)',
      'تياراً متردداً يعكس اتجاهه كل نصف دورة',
    ],
    correctIndex: 1,
    explanation:
      'أحسنت! نصفا الأسطوانة يتبادلان ملامسة الفرشتين كل نصف دورة في اللحظة التي ينعكس فيها التيار داخل الملف، فيظل التيار في الدائرة الخارجية موحد الاتجاه متغير الشدة.',
    hint: 'جرب الضغط على زر التبديل إلى (أسطوانة مشقوقة) في لوحة الدينامو ولاحظ منحنى السبورة وحركة مؤشر الجلفانومتر في اتجاه واحد فقط.',
  },
  {
    id: 'dynamo-effective',
    title: 'توقع قبل التجربة — القيمة الفعالة',
    question:
      'إذا كانت القيمة العظمى للقوة الدافعة الكهربية المتولدة في دينامو تيار متردد تساوي 100 V، فإن القيمة الفعالة (EMF eff) تساوي تقريباً:',
    options: ['50 V', '70.7 V', '141.4 V'],
    correctIndex: 1,
    explanation:
      'ممتاز! القيمة الفعالة للتيار المتردد الجيبي تساوي EMF_eff = EMF_max × sin(45°) = 100 × 0.707 = 70.7 V.',
    hint: 'راقب قيمة EMF الفعالة المعروضة على سبورة المعمل وقارنها بالقيمة العظمى عند تغيير التردد أو عدد اللفات.',
  },
];

export function createDynamoRig(scene) {
  const root = new THREE.Group();
  root.visible = false;
  root.position.set(0, 0.08, 0.15);
  scene.add(root);

  const labelTexture = (text, bg, fg = '#ffffff') => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 116);
    ctx.fillStyle = fg;
    ctx.font = 'bold 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const baseMat = new THREE.MeshStandardMaterial({
    color: '#3b2416',
    roughness: 0.65,
    metalness: 0.08,
  });
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 2.5), baseMat);
  basePlate.position.set(0, 0.08, 0);
  basePlate.receiveShadow = true;
  basePlate.castShadow = true;
  root.add(basePlate);

  const northMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.35,
    metalness: 0.35,
  });
  const southMat = new THREE.MeshStandardMaterial({
    color: '#2563eb',
    roughness: 0.35,
    metalness: 0.35,
  });

  const northPole = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, 1.45), northMat);
  northPole.position.set(-1.65, 1.05, 0);
  northPole.castShadow = true;
  root.add(northPole);

  const northBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.35),
    new THREE.MeshBasicMaterial({ map: labelTexture('N', '#991b1b') })
  );
  northBadge.position.set(-1.65, 1.05, 0.735);
  root.add(northBadge);

  const southPole = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, 1.45), southMat);
  southPole.position.set(1.65, 1.05, 0);
  southPole.castShadow = true;
  root.add(southPole);

  const southBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.35),
    new THREE.MeshBasicMaterial({ map: labelTexture('S', '#1e40af') })
  );
  southBadge.position.set(1.65, 1.05, 0.735);
  root.add(southBadge);

  const fieldArrows = [];
  const fieldMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.5,
  });
  for (let row = -1; row <= 1; row++) {
    for (let col = -1; col <= 1; col++) {
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.5, 8), fieldMat);
      line.rotation.z = Math.PI / 2;
      line.position.set(0, 1.05 + row * 0.36, col * 0.42);
      root.add(line);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 10), fieldMat);
      cone.rotation.z = -Math.PI / 2;
      cone.position.set(0, 1.05 + row * 0.36, col * 0.42);
      root.add(cone);
      fieldArrows.push({ cone, y: 1.05 + row * 0.36, z: col * 0.42, offset: (row + col + 2) * 0.25 });
    }
  }
    const rotorPivot = new THREE.Group();
  rotorPivot.position.set(0, 1.05, 0);
  root.add(rotorPivot);

  const shaftMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.85,
    roughness: 0.2,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.85, 18), shaftMat);
  shaft.rotation.x = Math.PI / 2;
  rotorPivot.add(shaft);

  const copperMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#9a3412',
    emissiveIntensity: 0.25,
    metalness: 0.75,
    roughness: 0.25,
  });

  const coilW = 1.75;
  const coilL = 1.25;
  const wireR = 0.045;

  const sideA = new THREE.Mesh(new THREE.CylinderGeometry(wireR, wireR, coilL, 14), copperMat);
  sideA.rotation.x = Math.PI / 2;
  sideA.position.set(-coilW / 2, 0, 0);
  rotorPivot.add(sideA);

  const sideB = new THREE.Mesh(new THREE.CylinderGeometry(wireR, wireR, coilL, 14), copperMat);
  sideB.rotation.x = Math.PI / 2;
  sideB.position.set(coilW / 2, 0, 0);
  rotorPivot.add(sideB);

  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(wireR, wireR, coilW, 14), copperMat);
  backBar.rotation.z = Math.PI / 2;
  backBar.position.set(0, 0, -coilL / 2);
  rotorPivot.add(backBar);

  const frontLeftBar = new THREE.Mesh(
    new THREE.CylinderGeometry(wireR, wireR, coilW * 0.42, 14),
    copperMat
  );
  frontLeftBar.rotation.z = Math.PI / 2;
  frontLeftBar.position.set(-coilW * 0.29, 0, coilL / 2);
  rotorPivot.add(frontLeftBar);

  const frontRightBar = new THREE.Mesh(
    new THREE.CylinderGeometry(wireR, wireR, coilW * 0.42, 14),
    copperMat
  );
  frontRightBar.rotation.z = Math.PI / 2;
  frontRightBar.position.set(coilW * 0.29, 0, coilL / 2);
  rotorPivot.add(frontRightBar);

  const currentArrowMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const arrowA = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 12), currentArrowMat);
  arrowA.position.set(-coilW / 2, 0.14, 0);
  rotorPivot.add(arrowA);

  const arrowB = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 12), currentArrowMat);
  arrowB.position.set(coilW / 2, 0.14, 0);
  rotorPivot.add(arrowB);

  const slipRingsGroup = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.85,
    roughness: 0.22,
  });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 14, 32), ringMat);
  ring1.position.set(0, 0, 0.88);
  slipRingsGroup.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 14, 32), ringMat);
  ring2.position.set(0, 0, 1.12);
  slipRingsGroup.add(ring2);
  rotorPivot.add(slipRingsGroup);

  const splitRingGroup = new THREE.Group();
  splitRingGroup.visible = false;
  const halfCyl1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.26, 24, 1, true, 0.18, Math.PI - 0.36),
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.85,
      roughness: 0.2,
      side: THREE.DoubleSide,
    })
  );
  halfCyl1.rotation.x = Math.PI / 2;
  halfCyl1.position.set(0, 0, 1.0);
  splitRingGroup.add(halfCyl1);

  const halfCyl2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.26, 24, 1, true, Math.PI + 0.18, Math.PI - 0.36),
    new THREE.MeshStandardMaterial({
      color: '#fde047',
      metalness: 0.85,
      roughness: 0.2,
      side: THREE.DoubleSide,
    })
  );
  halfCyl2.rotation.x = Math.PI / 2;
  halfCyl2.position.set(0, 0, 1.0);
  splitRingGroup.add(halfCyl2);
  rotorPivot.add(splitRingGroup);

  const brushMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.55,
    metalness: 0.3,
  });
  const leftBrush = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), brushMat);
  leftBrush.position.set(-0.22, 1.05, 1.0);
  root.add(leftBrush);

  const rightBrush = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), brushMat);
  rightBrush.position.set(0.22, 1.05, 1.0);
  root.add(rightBrush);

  const bulbSocket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.3 })
  );
  bulbSocket.position.set(1.75, 0.25, 0.92);
  root.add(bulbSocket);

  const bulbGlassMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#facc15',
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0.88,
    roughness: 0.15,
  });
  const bulbGlass = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), bulbGlassMat);
  bulbGlass.position.set(1.75, 0.48, 0.92);
  root.add(bulbGlass);

  const meterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.72, 0.32),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.3 })
  );
  meterBody.position.set(-1.75, 0.52, 0.92);
  root.add(meterBody);

  const dialFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.46),
    new THREE.MeshBasicMaterial({ color: '#f8fafc' })
  );
  dialFace.position.set(-1.75, 0.56, 1.085);
  root.add(dialFace);

  const dynamoNeedlePivot = new THREE.Group();
  dynamoNeedlePivot.position.set(-1.75, 0.39, 1.095);
  const needleBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.34, 0.015),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  needleBar.position.y = 0.15;
  dynamoNeedlePivot.add(needleBar);
  root.add(dynamoNeedlePivot);
  const waveHistory = [];

  function update(dt, state) {
    const freq = state.dynamoFreq || 1.2;
    const turns = state.dynamoTurns || 100;
    const isRectified = Boolean(state.dynamoRectified);
    const paused = Boolean(state.dynamoPaused);

    slipRingsGroup.visible = !isRectified;
    splitRingGroup.visible = isRectified;

    if (!paused) {
      state.dynamoAngle = (state.dynamoAngle || 0) + dt * freq * Math.PI * 2 * 0.45;
    }

    const theta = state.dynamoAngle || 0;
    rotorPivot.rotation.z = theta;

    fieldArrows.forEach((fa, idx) => {
      const shift = ((performance.now() * 0.0012 + fa.offset + idx * 0.07) % 1) - 0.5;
      fa.cone.position.x = shift * 2.1;
    });

    const omega = 2 * Math.PI * freq;
    const B = 0.35;
    const A = 0.04;
    const emfMax = turns * B * A * omega;
    const rawCos = Math.cos(theta);
    const signedWave = isRectified ? Math.abs(rawCos) : rawCos;
    const emfInst = emfMax * signedWave;
    const emfEff = emfMax * 0.7071;

    const arrowScale = Math.min(1.3, 0.35 + Math.abs(rawCos) * 0.95);
    arrowA.visible = Math.abs(rawCos) > 0.08;
    arrowB.visible = Math.abs(rawCos) > 0.08;
    arrowA.rotation.x = rawCos >= 0 ? Math.PI / 2 : -Math.PI / 2;
    arrowB.rotation.x = rawCos >= 0 ? -Math.PI / 2 : Math.PI / 2;
    arrowA.scale.setScalar(arrowScale);
    arrowB.scale.setScalar(arrowScale);

    const norm = emfMax > 0 ? emfInst / emfMax : 0;
    bulbGlassMat.emissiveIntensity = 0.12 + Math.abs(norm) * 2.6;
    dynamoNeedlePivot.rotation.z = -norm * 0.85;

    if (!paused) {
      waveHistory.push(norm);
      if (waveHistory.length > 140) waveHistory.shift();
    }

    const deg = Math.round(((theta * 180) / Math.PI) % 360 + 360) % 360;
    return {
      emfInst,
      emfMax,
      emfEff,
      deg,
      freq,
      turns,
      isRectified,
      paused,
      waveHistory,
    };
  }

  return {
    root,
    update,
  };
}

export function createDynamoBoardTexture(data) {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1600, 768);
  grad.addColorStop(0, '#0f2922');
  grad.addColorStop(1, '#091c18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1600, 768);

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 1560, 728);

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('المولد الكهربائي (الدينامو) — منهج الفيزياء للثانوية العامة', 1530, 78);

  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(
    data.isRectified
      ? 'نوع المبدّل: أسطوانة معدنية مشقوقة إلى نصفين (تيار موحد الاتجاه متغير الشدة)'
      : 'نوع المبدّل: حلقتان معدنيتان منزلقان (تيار متردد جيبي)',
    1530,
    126
  );

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(960, 165, 570, 535);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(960, 165, 570, 535);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('القانون:  EMF = N · B · A · ω · sin(θ)', 1500, 220);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`EMF اللحظية:  ${data.emfInst.toFixed(1)} V`, 1500, 295);

  ctx.fillStyle = '#4ade80';
  ctx.fillText(`EMF العظمى (Max):  ${data.emfMax.toFixed(1)} V`, 1500, 360);

  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`EMF الفعالة (Eff):  ${data.emfEff.toFixed(1)} V`, 1500, 425);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 27px sans-serif';
  ctx.fillText(`التردد (f): ${data.freq.toFixed(1)} Hz   |   اللفات (N): ${data.turns}`, 1500, 495);

  const isParallel = Math.abs(Math.cos((data.deg * Math.PI) / 180)) > 0.85;
  const isPerp = Math.abs(Math.cos((data.deg * Math.PI) / 180)) < 0.2;
  const statusText = isParallel
    ? 'وضع الملف الآن: موازي للمجال ⟵ EMF نهاية عظمى!'
    : isPerp
    ? 'وضع الملف الآن: عمودي على المجال ⟵ EMF تساوي صفر!'
    : 'وضع الملف الآن: مائل بزاوية ⟵ EMF لحظية متغيرة';

  ctx.fillStyle = isParallel ? '#4ade80' : isPerp ? '#f87171' : '#fde047';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(statusText, 1500, 565);

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('تصميم عمرو علي — معمل الفيزياء التفاعلي 3D', 1500, 665);

  const plotX = 70;
  const plotY = 165;
  const plotW = 840;
  const plotH = 535;
  const midY = plotY + plotH / 2;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.fillRect(plotX, plotY, plotW, plotH);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(plotX, plotY, plotW, plotH);

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(plotX + 20, midY);
  ctx.lineTo(plotX + plotW - 20, midY);
  ctx.stroke();

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('+EMF max', plotX + 24, plotY + 36);
  ctx.fillText('0 V', plotX + 24, midY - 10);
  if (!data.isRectified) {
    ctx.fillText('-EMF max', plotX + 24, plotY + plotH - 18);
  }

  const pts = data.waveHistory || [];
  if (pts.length > 1) {
    ctx.strokeStyle = data.isRectified ? '#4ade80' : '#facc15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const stepX = (plotW - 60) / 140;
    pts.forEach((v, i) => {
      const x = plotX + 30 + i * stepX;
      const y = midY - v * (plotH * 0.4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

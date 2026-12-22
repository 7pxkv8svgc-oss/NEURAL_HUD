/**
 * 3D Neuronal Connectome Engine — Organic Overdrive Edition (11/10)
 *
 * Pure ES module importing vendored `./vendor/three.module.min.js`
 * (zero external CDNs, zero WebGL post-processing bloom passes).
 *
 * Driven entirely by three JSON message types (`topology`, `state`, `event`):
 * - Clearance-aware adaptive spacing + live `setSpread()` scaling.
 * - Lush, sinuous 3-generation fractal dendritic arbors + terminal synaptic
 *   bouton clouds with radial outward bio-luminescent waves.
 * - Sweeping 12-strand helically braided organic nerve fascicles with 4.5s
 *   plasma afterglow, traveling white-hot depolarization wavefronts, and
 *   organic axonal varicosities (bioluminescent swellings along the fibers).
 * - Crisp living point-cloud somas with ignition-only volumetric plasma
 *   coronas, wireframe cages, 3-plane shockwave triads, and discharge sparks.
 * - High-voltage jagged bio-electric arcs on errors, high-intensity bursts,
 *   Replay, and Surge.
 * - Bidirectional traffic lane separation + 1-hop focus isolation on select.
 * - Quad-axis counter-rotating core reactor rings (on `core: true` node).
 * - Smooth 60 FPS cap + automatic pause on `document.hidden`.
 */

import * as THREE from './vendor/three.module.min.js';
import { mulberry32, resolveNodePositions, computeBoundingRadius } from './layout.js';

const BG_VOID = 0x03050a;
const IDLE_DENDRITE = new THREE.Color(0x162848);
const IDLE_AXON = new THREE.Color(0x264b80);
const CORTEX_LATTICE = new THREE.Color(0x13264a);
const BOUTON_IDLE = new THREE.Color(0x2f548f);
const VARICOSITY_IDLE = new THREE.Color(0x28548a);
const WHITE_HOT = new THREE.Color(0xffffff);

export const SIGNAL_PALETTE = {
  cyan:    new THREE.Color(0x00f0ff),
  amber:   new THREE.Color(0xffb000),
  crimson: new THREE.Color(0xff1e56),
  emerald: new THREE.Color(0x00ff9d),
  violet:  new THREE.Color(0xc85cff),
};

const MAX_PULSES = 2000;
const TAIL_POINTS = 10;
const MAX_SPARKS = 600;
const MAX_SHOCKWAVES = 96;
const MAX_ARCS = 40;
const TRACT_STEPS = 24;
const VARICOSITIES_PER_TRACT = 16;

function resolveColor(keyOrHex, fallback = SIGNAL_PALETTE.cyan) {
  if (!keyOrHex) return fallback.clone();
  const s = String(keyOrHex).trim().toLowerCase();
  if (SIGNAL_PALETTE[s]) return SIGNAL_PALETTE[s].clone();
  try {
    return new THREE.Color(s.startsWith('0x') ? parseInt(s.slice(2), 16) : s);
  } catch {
    return fallback.clone();
  }
}

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.16, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.40, 'rgba(255,255,255,0.24)');
  grad.addColorStop(0.74, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function makeUnitRingGeo(segments = 40) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export function mountConnectome(container, opts = {}) {
  const onNodeSelect = typeof opts.onNodeSelect === 'function' ? opts.onNodeSelect : () => {};
  let width = container.clientWidth || 800;
  let height = container.clientHeight || 560;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_VOID);
  scene.fog = new THREE.FogExp2(BG_VOID, 0.014);

  let defaultCam = { radius: 22.0, theta: 0.16, phi: 1.18 };
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 280);
  let camRadius = defaultCam.radius;
  let camTheta = defaultCam.theta;
  let camPhi = defaultCam.phi;
  let autoOrbit = opts.autoOrbit !== false;
  let currentSpread = Number.isFinite(opts.spread) ? opts.spread : 1.0;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
  renderer.setSize(width, height);
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const glowTexture = makeGlowTexture();
  const shockUnitGeo = makeUnitRingGeo(40);

  // Projected 2D Callout Pin Overlay
  const pinLayer = document.createElement('div');
  pinLayer.className = 'pin-layer';
  container.appendChild(pinLayer);

  let worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Persistent luminous comet-tail swarm & discharge spark buffers
  const totalPulseVerts = MAX_PULSES * TAIL_POINTS;
  const pulsePos = new Float32Array(totalPulseVerts * 3);
  const pulseCol = new Float32Array(totalPulseVerts * 3);
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
  pulseGeo.setAttribute('color', new THREE.BufferAttribute(pulseCol, 3));
  const pulseCloud = new THREE.Points(
    pulseGeo,
    new THREE.PointsMaterial({
      size: 0.32,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  pulseCloud.renderOrder = 9;
  scene.add(pulseCloud);

  const sparkPos = new Float32Array(MAX_SPARKS * 3);
  const sparkCol = new Float32Array(MAX_SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkCloud = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      size: 0.19,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sparkCloud.renderOrder = 8;
  scene.add(sparkCloud);

  // Live topology state
  let currentTopology = null;
  let rand = mulberry32(20260101);
  let nodeMap = new Map();
  let edgeList = [];
  let coreNodeId = null;
  let coreMetrics = { ring1: 0.2, ring2: 0.5, rate: 0, color: SIGNAL_PALETTE.violet.clone() };
  let pinEls = {};
  let pinBaseLabels = {};
  let somaMeshes = {};
  let arborRanges = {};
  let tractRanges = {};
  let dendriteParams = [];
  let axonParams = [];
  let dendriteColAttr = null;
  let axonColAttr = null;
  let boutonColAttr = null;
  let varicosityColAttr = null;
  let cortexLines = null;
  let cortexMat = null;
  let starField = null;
  let gyroGroup = null;
  let gyroPlasma = null;
  let gyroRing1 = null;
  let gyroRing2 = null;
  let gyroRate = null;

  // 1-hop focus state
  let selectedNodeId = null;
  let focusedNodes = null;
  let focusedEdges = null;

  const activePulses = [];
  const activeSparks = [];
  const shockwaves = [];
  const lightningArcs = [];
  const pendingTimers = new Set();

  function scheduleTimeout(fn, delayMs) {
    const id = window.setTimeout(() => {
      pendingTimers.delete(id);
      if (!disposed) fn();
    }, delayMs);
    pendingTimers.add(id);
  }

  function clearPendingTimers() {
    for (const id of pendingTimers) window.clearTimeout(id);
    pendingTimers.clear();
  }

  function disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry && obj.geometry !== shockUnitGeo) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    scene.remove(group);
  }

  function clearTransientEffects() {
    while (shockwaves.length > 0) {
      const sw = shockwaves.pop();
      scene.remove(sw.mesh);
      sw.mesh.material.dispose();
    }
    while (lightningArcs.length > 0) {
      const arc = lightningArcs.pop();
      scene.remove(arc.line);
      arc.geo.dispose();
      arc.mat.dispose();
    }
  }

  function recomputeFocusSets() {
    if (!selectedNodeId || !nodeMap.has(selectedNodeId)) {
      focusedNodes = null;
      focusedEdges = null;
      return;
    }
    focusedNodes = new Set([selectedNodeId]);
    focusedEdges = new Set();
    for (const edge of edgeList) {
      if (edge.from === selectedNodeId || edge.to === selectedNodeId) {
        focusedEdges.add(edge);
        focusedNodes.add(edge.from);
        focusedNodes.add(edge.to);
      }
    }
  }

  function makeGyroRing(radius, segments, colorHex) {
    const verts = [];
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 0.72) / segments) * Math.PI * 2;
      verts.push(
        Math.cos(a0) * radius, 0, Math.sin(a0) * radius,
        Math.cos(a1) * radius, 0, Math.sin(a1) * radius
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.LineSegments(geo, mat);
  }

  function evalStrandPoint(strand, t, laneOffset = 0) {
    const env = Math.sin(t * Math.PI);
    const twist = strand.phase + t * Math.PI * 3.5;
    return strand.curve
      .getPoint(t)
      .addScaledVector(strand.perp1, (Math.cos(twist) * strand.amp + laneOffset) * env)
      .addScaledVector(strand.perp2, Math.sin(twist) * strand.amp * env);
  }

  function buildTopology(topo, preserveCameraAngle = false) {
    if (!topo || !Array.isArray(topo.nodes) || topo.nodes.length === 0) return;

    const prevStates = new Map();
    if (preserveCameraAngle) {
      for (const [id, n] of nodeMap.entries()) {
        prevStates.set(id, { state: { ...n.state }, meta: { ...n.meta }, baseLabel: pinBaseLabels[id] });
      }
    }

    clearPendingTimers();
    clearTransientEffects();
    activePulses.length = 0;
    activeSparks.length = 0;
    pulsePos.fill(9999);
    pulseCol.fill(0);
    sparkPos.fill(9999);
    sparkCol.fill(0);
    pulseGeo.attributes.position.needsUpdate = true;
    pulseGeo.attributes.color.needsUpdate = true;
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;

    disposeGroup(worldGroup);
    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    pinLayer.innerHTML = '';
    pinEls = {};
    pinBaseLabels = {};
    somaMeshes = {};
    arborRanges = {};
    tractRanges = {};
    dendriteParams = [];
    axonParams = [];
    nodeMap = new Map();
    edgeList = [];
    varicosityColAttr = null;
    gyroGroup = null;
    gyroPlasma = null;
    gyroRing1 = null;
    gyroRing2 = null;
    gyroRate = null;

    const topoSeed = Number.isFinite(topo.seed) ? topo.seed : 20260101;
    rand = mulberry32(topoSeed);

    const posMap = resolveNodePositions(topo.nodes, topo.edges || [], topoSeed, currentSpread);
    const boundingR = computeBoundingRadius(posMap);
    const shellR = Math.max(8.4, boundingR * 1.18);

    scene.fog.density = Math.max(0.008, Math.min(0.026, 0.22 / shellR));

    const prevDefaultRadius = defaultCam.radius;
    defaultCam = {
      radius: Math.max(13.8, boundingR * 2.15),
      theta: 0.16,
      phi: 1.18,
    };
    if (preserveCameraAngle && prevDefaultRadius > 0) {
      camRadius = Math.max(5.5, Math.min(85.0, camRadius * (defaultCam.radius / prevDefaultRadius)));
    } else {
      camRadius = defaultCam.radius;
      camTheta = defaultCam.theta;
      camPhi = defaultCam.phi;
    }
    updateCamera();

    const coreDef = topo.nodes.find((n) => n.core === true) || null;
    coreNodeId = coreDef ? coreDef.id : null;

    for (const raw of topo.nodes) {
      if (!raw || !raw.id) continue;
      const pos = posMap.get(raw.id) || [0, 0, 0];
      const radius = Number.isFinite(raw.radius) && raw.radius > 0
        ? raw.radius
        : (raw.core ? 1.04 : 0.56);
      const baseColor = resolveColor(raw.color, SIGNAL_PALETTE.cyan);
      const label = String(raw.label || raw.id);
      const prev = prevStates.get(raw.id);

      const node = {
        id: raw.id,
        label,
        group: String(raw.group || 'default'),
        core: Boolean(raw.core),
        radius,
        pos,
        color: baseColor,
        meta: prev ? prev.meta : { ...(raw.meta || {}) },
        state: prev ? prev.state : {
          load: 0,
          mem: 0,
          temp: null,
          status: 'ok',
          badge: '',
        },
      };
      nodeMap.set(node.id, node);

      const el = document.createElement('div');
      el.className = 'soma-pin';
      el.dataset.nodeId = node.id;
      if (node.id === selectedNodeId) el.classList.add('selected');
      el.textContent = prev?.baseLabel || label;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectNode(selectedNodeId === node.id ? null : node.id);
      });
      pinLayer.appendChild(el);
      pinEls[node.id] = el;
      pinBaseLabels[node.id] = prev?.baseLabel || label;
    }

    // 1. Geodesic Cortical Shell + Deep-Space Starfield
    const cortexGeo = new THREE.IcosahedronGeometry(shellR, 2);
    cortexMat = new THREE.LineBasicMaterial({
      color: CORTEX_LATTICE,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    cortexLines = new THREE.LineSegments(new THREE.WireframeGeometry(cortexGeo), cortexMat);
    worldGroup.add(cortexLines);

    const starCount = 620;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const rr = shellR * (0.85 + rand() * 1.45);
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      starPos[i * 3] = rr * s * Math.cos(th);
      starPos[i * 3 + 1] = rr * u * 0.74;
      starPos[i * 3 + 2] = rr * s * Math.sin(th);
      const b = 0.28 + rand() * 0.65;
      starCol[i * 3] = 0.25 * b;
      starCol[i * 3 + 1] = 0.58 * b;
      starCol[i * 3 + 2] = 0.95 * b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 0.075,
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    worldGroup.add(starField);

    // 2A. Lush, Sinuous 3-Gen Fractal Dendritic Arbors (Organic Silhouette)
    const dendPos = [];
    const dendCol = [];
    const boutonPositions = [];
    const boutonColors = [];

    for (const [id, node] of nodeMap.entries()) {
      const startV = dendPos.length / 3;
      const bStart = boutonPositions.length / 3;
      const origin = new THREE.Vector3(...node.pos);
      const branches = node.core ? 112 : 82;

      for (let b = 0; b < branches; b++) {
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const rr = Math.sqrt(Math.max(0, 1 - u * u));
        const dir = new THREE.Vector3(rr * Math.cos(th), u, rr * Math.sin(th));

        // Asymmetric organic primary branch with subtle mid-bend (lush, airy silhouette)
        const asym = 0.78 + Math.pow(rand(), 1.3) * 0.78;
        const len1 = node.radius * (0.76 + rand() * 0.64) * asym;
        const bend = new THREE.Vector3((rand() - 0.5) * 0.34, (rand() - 0.5) * 0.34, (rand() - 0.5) * 0.34);
        const elbow = origin.clone().addScaledVector(dir, len1 * 0.52).addScaledVector(bend, node.radius * 0.42);
        const mid = origin.clone().addScaledVector(dir, len1).addScaledVector(bend, node.radius * 0.32);

        dendPos.push(origin.x, origin.y, origin.z, elbow.x, elbow.y, elbow.z);
        dendCol.push(
          IDLE_DENDRITE.r, IDLE_DENDRITE.g, IDLE_DENDRITE.b,
          IDLE_DENDRITE.r * 1.15, IDLE_DENDRITE.g * 1.15, IDLE_DENDRITE.b * 1.15
        );
        dendriteParams.push(0.04, 0.22);

        dendPos.push(elbow.x, elbow.y, elbow.z, mid.x, mid.y, mid.z);
        dendCol.push(
          IDLE_DENDRITE.r * 1.15, IDLE_DENDRITE.g * 1.15, IDLE_DENDRITE.b * 1.15,
          IDLE_DENDRITE.r * 1.05, IDLE_DENDRITE.g * 1.05, IDLE_DENDRITE.b * 1.05
        );
        dendriteParams.push(0.22, 0.44);

        const forks = node.core ? 2 : (rand() > 0.28 ? 2 : 1);
        for (let f = 0; f < forks; f++) {
          const fDir = dir
            .clone()
            .add(new THREE.Vector3((rand() - 0.5) * 0.95, (rand() - 0.5) * 0.95, (rand() - 0.5) * 0.95))
            .normalize();
          const mid2 = mid.clone().addScaledVector(fDir, node.radius * (0.44 + rand() * 0.46) * asym);
          dendPos.push(mid.x, mid.y, mid.z, mid2.x, mid2.y, mid2.z);
          dendCol.push(
            IDLE_DENDRITE.r, IDLE_DENDRITE.g, IDLE_DENDRITE.b,
            IDLE_DENDRITE.r * 0.82, IDLE_DENDRITE.g * 0.82, IDLE_DENDRITE.b * 0.82
          );
          dendriteParams.push(0.44, 0.74);

          const tDir = fDir
            .clone()
            .add(new THREE.Vector3((rand() - 0.5) * 1.25, (rand() - 0.5) * 1.25, (rand() - 0.5) * 1.25))
            .normalize();
          const tip = mid2.clone().addScaledVector(tDir, node.radius * (0.28 + rand() * 0.34) * asym);
          dendPos.push(mid2.x, mid2.y, mid2.z, tip.x, tip.y, tip.z);
          dendCol.push(
            IDLE_DENDRITE.r * 0.72, IDLE_DENDRITE.g * 0.72, IDLE_DENDRITE.b * 0.72,
            IDLE_DENDRITE.r * 0.42, IDLE_DENDRITE.g * 0.42, IDLE_DENDRITE.b * 0.42
          );
          dendriteParams.push(0.74, 1.0);

          boutonPositions.push(tip.x, tip.y, tip.z);
          boutonColors.push(BOUTON_IDLE.r, BOUTON_IDLE.g, BOUTON_IDLE.b);
        }
      }

      arborRanges[id] = {
        startVertex: startV,
        count: dendPos.length / 3 - startV,
        boutonStart: bStart,
        boutonCount: boutonPositions.length / 3 - bStart,
      };
    }

    const dendGeo = new THREE.BufferGeometry();
    dendGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dendPos), 3));
    dendriteColAttr = new THREE.BufferAttribute(new Float32Array(dendCol), 3);
    dendGeo.setAttribute('color', dendriteColAttr);
    const dendriteMesh = new THREE.LineSegments(
      dendGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    worldGroup.add(dendriteMesh);

    // 2B. Sweeping 12-Strand Organic Nerve Fascicles + Bioluminescent Varicosities
    const axonPos = [];
    const axonCol = [];
    const varicosityPos = [];
    const varicosityCol = [];

    for (const rawEdge of (topo.edges || [])) {
      if (!rawEdge || !rawEdge.from || !rawEdge.to) continue;
      const nodeA = nodeMap.get(rawEdge.from);
      const nodeB = nodeMap.get(rawEdge.to);
      if (!nodeA || !nodeB || rawEdge.from === rawEdge.to) continue;

      const edgeId = String(rawEdge.id || `${rawEdge.from}->${rawEdge.to}`);
      const strandCount = Math.max(1, Math.min(24, Number.isFinite(rawEdge.strands) ? Math.round(rawEdge.strands) : 12));
      const baseColor = resolveColor(rawEdge.color, SIGNAL_PALETTE.cyan);

      const pA = new THREE.Vector3(...nodeA.pos);
      const pB = new THREE.Vector3(...nodeB.pos);
      const axis = pB.clone().sub(pA);
      const edgeLen = Math.max(0.5, axis.length());
      const up = Math.abs(axis.y / edgeLen) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0);
      const perp1 = new THREE.Vector3().crossVectors(axis, up).normalize();
      const perp2 = new THREE.Vector3().crossVectors(axis, perp1).normalize();

      // Organic sweeping S-curve / bow per nerve bundle
      const bowAngle = rand() * Math.PI * 2;
      const bowMag = Math.min(1.65, edgeLen * (0.10 + rand() * 0.08));
      const midC1 = pA.clone().lerp(pB, 0.33)
        .addScaledVector(perp1, Math.cos(bowAngle) * bowMag)
        .addScaledVector(perp2, Math.sin(bowAngle) * bowMag);
      const midC2 = pA.clone().lerp(pB, 0.67)
        .addScaledVector(perp1, Math.cos(bowAngle + 0.75) * bowMag)
        .addScaledVector(perp2, Math.sin(bowAngle + 0.75) * bowMag);
      const centerCurve = new THREE.CubicBezierCurve3(pA, midC1, midC2, pB);

      const startV = axonPos.length / 3;
      const strands = [];

      for (let s = 0; s < strandCount; s++) {
        const phase = (s / strandCount) * Math.PI * 2;
        // Scale curve width & braid amplitude proportionally to edgeLen so bundles stay sweeping & organic at any spread
        const amp = Math.max(0.11, Math.min(0.44, edgeLen * (0.024 + (s % 3) * 0.017)));
        const arch = Math.max(0.38, Math.min(1.55, edgeLen * (0.092 + (s % 4) * 0.044)));
        const c1 = midC1.clone().addScaledVector(perp1, Math.cos(phase) * arch).addScaledVector(perp2, Math.sin(phase) * arch);
        const c2 = midC2.clone().addScaledVector(perp1, Math.cos(phase + 1.5) * arch).addScaledVector(perp2, Math.sin(phase + 1.5) * arch);
        const baseCurve = new THREE.CubicBezierCurve3(pA, c1, c2, pB);
        strands.push({ curve: baseCurve, phase, amp, perp1, perp2 });

        let prev = pA.clone();
        for (let i = 1; i <= TRACT_STEPS; i++) {
          const t0 = (i - 1) / TRACT_STEPS;
          const t1 = i / TRACT_STEPS;
          const env = Math.sin(t1 * Math.PI);
          const twist = phase + t1 * Math.PI * 3.5;
          const pt = baseCurve
            .getPoint(t1)
            .addScaledVector(perp1, Math.cos(twist) * amp * env)
            .addScaledVector(perp2, Math.sin(twist) * amp * env);
          axonPos.push(prev.x, prev.y, prev.z, pt.x, pt.y, pt.z);
          axonCol.push(
            IDLE_AXON.r, IDLE_AXON.g, IDLE_AXON.b,
            IDLE_AXON.r, IDLE_AXON.g, IDLE_AXON.b
          );
          axonParams.push(t0, t1);
          prev = pt;
        }
      }

      // Organic axonal varicosities (bioluminescent swellings nestled along the strands)
      const varStart = varicosityPos.length / 3;
      const varParams = [];
      for (let vi = 0; vi < VARICOSITIES_PER_TRACT; vi++) {
        const vt = 0.09 + ((vi + 0.15 + rand() * 0.7) / VARICOSITIES_PER_TRACT) * 0.82;
        const strand = strands[vi % strands.length];
        const pt = evalStrandPoint(strand, vt, 0);
        varicosityPos.push(pt.x, pt.y, pt.z);
        varicosityCol.push(VARICOSITY_IDLE.r, VARICOSITY_IDLE.g, VARICOSITY_IDLE.b);
        varParams.push(vt);
      }

      const info = {
        id: edgeId,
        from: rawEdge.from,
        to: rawEdge.to,
        label: rawEdge.label || '',
        startVertex: startV,
        count: axonPos.length / 3 - startV,
        varStart,
        varParams,
        strands,
        centerCurve,
        perp1,
        perp2,
        heat: 0,
        color: baseColor,
        waves: [],
      };
      edgeList.push(info);
      tractRanges[`${rawEdge.from}->${rawEdge.to}`] = info;
      if (!tractRanges[`${rawEdge.to}->${rawEdge.from}`]) {
        tractRanges[`${rawEdge.to}->${rawEdge.from}`] = info;
      }
    }

    const axonGeo = new THREE.BufferGeometry();
    axonGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(axonPos), 3));
    axonColAttr = new THREE.BufferAttribute(new Float32Array(axonCol), 3);
    axonGeo.setAttribute('color', axonColAttr);
    const axonMesh = new THREE.LineSegments(
      axonGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    axonMesh.renderOrder = 2;
    worldGroup.add(axonMesh);

    if (varicosityPos.length > 0) {
      const varGeo = new THREE.BufferGeometry();
      varGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(varicosityPos), 3));
      varicosityColAttr = new THREE.BufferAttribute(new Float32Array(varicosityCol), 3);
      varGeo.setAttribute('color', varicosityColAttr);
      const varCloud = new THREE.Points(
        varGeo,
        new THREE.PointsMaterial({
          size: 0.17,
          map: glowTexture,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          alphaTest: 0.01,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      varCloud.renderOrder = 4;
      worldGroup.add(varCloud);
    }

    const boutonGeo = new THREE.BufferGeometry();
    boutonGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(boutonPositions), 3));
    boutonColAttr = new THREE.BufferAttribute(new Float32Array(boutonColors), 3);
    boutonGeo.setAttribute('color', boutonColAttr);
    const boutonCloud = new THREE.Points(
      boutonGeo,
      new THREE.PointsMaterial({
        size: 0.115,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    boutonCloud.renderOrder = 3;
    worldGroup.add(boutonCloud);

    // 3. Crisp Point-Cloud Somas + Ignition-Only Plasma Coronas + Wireframe Cages
    for (const [id, node] of nodeMap.entries()) {
      const ptsCount = node.core ? 360 : 170;
      const pArr = new Float32Array(ptsCount * 3);
      const baseArr = new Float32Array(ptsCount * 3);
      for (let i = 0; i < ptsCount; i++) {
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const rad = node.radius * (0.15 + Math.pow(rand(), 0.5) * 0.62);
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const x = rad * s * Math.cos(th);
        const y = rad * u;
        const z = rad * s * Math.sin(th);
        pArr[i * 3] = x; pArr[i * 3 + 1] = y; pArr[i * 3 + 2] = z;
        baseArr[i * 3] = x; baseArr[i * 3 + 1] = y; baseArr[i * 3 + 2] = z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
      const mat = new THREE.PointsMaterial({
        color: node.core ? node.color.clone() : node.color.clone().lerp(IDLE_DENDRITE, 0.35),
        size: node.core ? 0.145 : 0.11,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pts = new THREE.Points(geo, mat);
      pts.position.set(...node.pos);
      pts.renderOrder = 6;
      worldGroup.add(pts);

      // Zero-rest corona: invisible at rest, blooms briefly on peak TX/RX ignition
      const haloMat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: node.color.clone(),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(...node.pos);
      const baseHaloScale = node.radius * (node.core ? 2.1 : 1.7);
      halo.scale.set(baseHaloScale, baseHaloScale, 1);
      halo.renderOrder = 5;
      worldGroup.add(halo);

      // Wireframe cage: hidden at rest (no geometric crystal ball look), flares on fire
      const cageGeo = new THREE.WireframeGeometry(new THREE.OctahedronGeometry(node.radius * 0.92, 1));
      const cageMat = new THREE.LineBasicMaterial({
        color: IDLE_DENDRITE.clone(),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cage = new THREE.LineSegments(cageGeo, cageMat);
      cage.position.set(...node.pos);
      cage.renderOrder = 4;
      worldGroup.add(cage);

      somaMeshes[id] = {
        pts,
        geo,
        mat,
        halo,
        haloMat,
        baseHaloScale,
        cage,
        cageMat,
        baseArr,
        radius: node.radius,
        rxFlash: 0,
        txFlash: 0,
        dendriteWave: 2.0,
        flashColor: node.color.clone(),
      };
    }

    // 4. Quad-Axis Counter-Rotating Core Reactor Rings (if any node has `core: true`)
    if (coreNodeId && nodeMap.has(coreNodeId)) {
      const cNode = nodeMap.get(coreNodeId);
      const rScale = Math.max(0.85, cNode.radius / 1.04);
      gyroGroup = new THREE.Group();
      gyroGroup.position.set(...cNode.pos);
      gyroPlasma = makeGyroRing(1.36 * rScale, 48, 0xffffff);
      gyroRing1 = makeGyroRing(1.68 * rScale, 64, 0x00f0ff);
      gyroRing2 = makeGyroRing(2.02 * rScale, 48, 0x00ff9d);
      gyroRate = makeGyroRing(2.38 * rScale, 40, 0xc85cff);
      gyroPlasma.rotation.x = Math.PI * 0.45;
      gyroRing2.rotation.x = Math.PI * 0.30;
      gyroRate.rotation.z = Math.PI * 0.28;
      gyroGroup.add(gyroPlasma, gyroRing1, gyroRing2, gyroRate);
      worldGroup.add(gyroGroup);
    }

    recomputeFocusSets();
  }

  function setTopology(topo) {
    currentTopology = topo;
    buildTopology(topo, false);
  }

  function setSpread(val) {
    const next = Math.max(0.65, Math.min(2.4, Number(val) || 1.0));
    if (Math.abs(next - currentSpread) < 0.005) return currentSpread;
    currentSpread = next;
    if (currentTopology) {
      buildTopology(currentTopology, true);
    }
    return currentSpread;
  }

  function spawnLightningArc(tr, color, reverse = false) {
    if (!tr || !tr.centerCurve) return;
    if (lightningArcs.length >= MAX_ARCS) {
      const old = lightningArcs.shift();
      scene.remove(old.line);
      old.geo.dispose();
      old.mat.dispose();
    }
    const segs = 18;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const frac = i / segs;
      const t = reverse ? 1.0 - frac : frac;
      const base = tr.centerCurve.getPoint(t);
      const env = Math.sin(frac * Math.PI);
      const j1 = (rand() - 0.5) * 0.95 * env;
      const j2 = (rand() - 0.5) * 0.95 * env;
      base.addScaledVector(tr.perp1, j1).addScaledVector(tr.perp2, j2);
      pts.push(base);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: WHITE_HOT.clone().lerp(color, 0.32),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 7;
    scene.add(line);
    lightningArcs.push({
      line,
      geo,
      mat,
      elapsed: 0,
      duration: 0.24 + rand() * 0.16,
      color: color.clone(),
    });
  }

  function spawnDischargeSparks(nodeId, color, count = 20) {
    const node = nodeMap.get(nodeId);
    if (!node) return;
    for (let i = 0; i < count; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const spd = 1.8 + rand() * 3.2;
      activeSparks.push({
        x: node.pos[0],
        y: node.pos[1],
        z: node.pos[2],
        vx: s * Math.cos(th) * spd,
        vy: u * spd,
        vz: s * Math.sin(th) * spd,
        life: 0,
        maxLife: 0.45 + rand() * 0.45,
        color,
      });
      if (activeSparks.length > MAX_SPARKS) activeSparks.shift();
    }
  }

  function spawnShockwaveTriad(nodeId, type, color) {
    const node = nodeMap.get(nodeId);
    if (!node) return;
    const planes = [
      [0, 0, 0],
      [Math.PI * 0.5, 0, 0],
      [0, Math.PI * 0.5, 0],
    ];
    for (let pIdx = 0; pIdx < planes.length; pIdx++) {
      if (shockwaves.length >= MAX_SHOCKWAVES) {
        const old = shockwaves.shift();
        scene.remove(old.mesh);
        old.mesh.material.dispose();
      }
      const mat = new THREE.LineBasicMaterial({
        color: pIdx === 0 ? WHITE_HOT.clone().lerp(color, 0.45) : color.clone(),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.LineLoop(shockUnitGeo, mat);
      ring.position.set(...node.pos);
      ring.rotation.set(...planes[pIdx]);
      scene.add(ring);
      shockwaves.push({
        mesh: ring,
        nodeId,
        type,
        elapsed: -(pIdx * 0.06),
        duration: type === 'tx' ? 0.95 : 0.55,
        baseR: node.radius,
      });
    }
  }

  function makeFallbackStrand(aNode, bNode) {
    const pA = new THREE.Vector3(...aNode.pos);
    const pB = new THREE.Vector3(...bNode.pos);
    const mid = pA.clone().lerp(pB, 0.5);
    mid.y += 1.4;
    const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
    return {
      curve,
      phase: 0,
      amp: 0.16,
      perp1: new THREE.Vector3(0, 1, 0),
      perp2: new THREE.Vector3(0, 0, 1),
    };
  }

  function spawnPulseBurst(a, b, color, burstOpts = {}) {
    const aNode = nodeMap.get(a);
    const bNode = nodeMap.get(b);
    if (!aNode || !bNode) return;

    const tr = tractRanges[`${a}->${b}`];
    const col = color instanceof THREE.Color ? color : resolveColor(color);
    const intensity = Math.max(0.1, Math.min(3.0, Number(burstOpts.intensity || 1)));
    const count = Math.max(1, Math.min(120, Math.round((burstOpts.count || 24) * (0.65 + intensity * 0.35))));
    const speedBase = Math.max(0.65, Math.min(2.6, 120 / Math.max(14, Number(burstOpts.latencyMs || 42))));

    let reverse = false;
    let strands = null;

    if (tr) {
      reverse = tr.from !== a;
      strands = tr.strands;
      tr.heat = 1.0;
      tr.color.copy(col);
      tr.waves.push({ t: 0, speed: speedBase * 1.15, reverse, color: col.clone() });
      if (tr.waves.length > 8) tr.waves.shift();

      const isCrimson = col.r > 0.85 && col.g < 0.25;
      if (burstOpts.forceArc || intensity >= 1.15 || isCrimson) {
        spawnLightningArc(tr, col, reverse);
      }
    } else {
      strands = [makeFallbackStrand(aNode, bNode)];
    }

    const srcSoma = somaMeshes[a];
    if (srcSoma) {
      srcSoma.txFlash = 1.0;
      srcSoma.dendriteWave = 0.0;
      srcSoma.flashColor.copy(col);
    }
    if (!burstOpts.quietShock) {
      spawnShockwaveTriad(a, 'tx', col);
      spawnDischargeSparks(a, col, Math.round((burstOpts.sparkCount || 18) * intensity));
    }

    const laneOffset = reverse ? -0.18 : 0.18;

    for (let k = 0; k < count; k++) {
      const strand = strands[k % strands.length];
      activePulses.push({
        fromId: a,
        toId: b,
        strand,
        reverse,
        laneOffset,
        t: -(k * 0.028),
        speed: speedBase * (0.86 + rand() * 0.34),
        color: col,
        firedRx: false,
      });
      if (activePulses.length > MAX_PULSES) activePulses.shift();
    }
  }

  function flareNode(id, color, intensity = 1) {
    const sm = somaMeshes[id];
    if (!sm) return;
    const col = color instanceof THREE.Color ? color : resolveColor(color);
    sm.txFlash = 1.0;
    sm.rxFlash = 0.8;
    sm.dendriteWave = 0.0;
    sm.flashColor.copy(col);
    spawnShockwaveTriad(id, 'tx', col);
    spawnDischargeSparks(id, col, Math.round(18 * intensity));
  }

  function applyState(stateMsg) {
    if (!stateMsg || typeof stateMsg !== 'object') return;
    if (stateMsg.core && typeof stateMsg.core === 'object') {
      const c = stateMsg.core;
      if (Number.isFinite(c.ring1)) coreMetrics.ring1 = Math.max(0, Math.min(1, c.ring1));
      if (Number.isFinite(c.ring2)) coreMetrics.ring2 = Math.max(0, Math.min(1, c.ring2));
      if (Number.isFinite(c.rate)) coreMetrics.rate = Math.max(0, c.rate);
      if (c.color) coreMetrics.color = resolveColor(c.color, SIGNAL_PALETTE.violet);
    }

    if (stateMsg.nodes && typeof stateMsg.nodes === 'object') {
      for (const [id, patch] of Object.entries(stateMsg.nodes)) {
        const node = nodeMap.get(id);
        if (!node || !patch || typeof patch !== 'object') continue;
        if (Number.isFinite(patch.load)) node.state.load = Math.max(0, Math.min(1, patch.load));
        if (Number.isFinite(patch.mem)) node.state.mem = Math.max(0, Math.min(1, patch.mem));
        if (patch.temp === null || Number.isFinite(patch.temp)) node.state.temp = patch.temp;
        if (typeof patch.status === 'string') node.state.status = patch.status;
        if (typeof patch.badge === 'string') node.state.badge = patch.badge;
        if (patch.meta && typeof patch.meta === 'object') {
          node.meta = { ...node.meta, ...patch.meta };
        }

        if (node.state.status === 'offline') {
          pinBaseLabels[id] = `${node.label} · OFFLINE`;
        } else if (node.state.badge) {
          pinBaseLabels[id] = `${node.label} · ${node.state.badge}`;
        } else {
          const parts = [node.label];
          if (Number.isFinite(patch.load)) parts.push(`${Math.round(node.state.load * 100)}%`);
          if (Number.isFinite(node.state.temp)) parts.push(`${Math.round(node.state.temp)}C`);
          pinBaseLabels[id] = parts.join(' · ');
        }
      }
    }
  }

  function emitEvent(ev, optsOverride = {}) {
    if (!ev || !Array.isArray(ev.path) || ev.path.length === 0) return;
    const col = resolveColor(ev.kind, SIGNAL_PALETTE.cyan);
    const intensity = Number.isFinite(ev.intensity) ? ev.intensity : 1.0;
    const latencyMs = Number.isFinite(ev.latency_ms) ? ev.latency_ms : 42;
    const burstCount = Number.isFinite(ev.burst_count) ? ev.burst_count : (optsOverride.burstCount || 26);
    const hopDelayMs = Number.isFinite(optsOverride.hopDelayMs) ? optsOverride.hopDelayMs : 130;

    if (ev.path.length === 1) {
      flareNode(ev.path[0], col, intensity);
      return;
    }

    for (let i = 0; i < ev.path.length - 1; i++) {
      const from = ev.path[i];
      const to = ev.path[i + 1];
      scheduleTimeout(() => {
        spawnPulseBurst(from, to, col, {
          count: burstCount,
          latencyMs: latencyMs * (optsOverride.latencyScale || 1),
          intensity,
          sparkCount: 22,
          forceArc: Boolean(optsOverride.forceArc),
        });
      }, i * hopDelayMs);
    }
  }

  function applyMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'topology') setTopology(msg);
    else if (msg.type === 'state') applyState(msg);
    else if (msg.type === 'event') emitEvent(msg);
  }

  function triggerSurge() {
    const keys = Object.keys(SIGNAL_PALETTE);
    edgeList.forEach((edge, idx) => {
      scheduleTimeout(() => {
        spawnPulseBurst(edge.from, edge.to, SIGNAL_PALETTE[keys[idx % keys.length]], {
          count: 36,
          latencyMs: 28,
          intensity: 1.4,
          sparkCount: 26,
          forceArc: true,
        });
      }, idx * 55);
    });
  }

  function selectNode(id) {
    selectedNodeId = id && nodeMap.has(id) ? id : null;
    recomputeFocusSets();
    for (const [nid, el] of Object.entries(pinEls)) {
      el.classList.toggle('selected', nid === selectedNodeId);
    }
    onNodeSelect(selectedNodeId, selectedNodeId ? nodeMap.get(selectedNodeId) || null : null);
  }

  // Camera controls + click-background-to-clear-focus
  let isDragging = false;
  let dragDistance = 0;
  let lastX = 0;
  let lastY = 0;

  function updateCamera() {
    camera.position.x = camRadius * Math.sin(camPhi) * Math.sin(camTheta);
    camera.position.y = camRadius * Math.cos(camPhi);
    camera.position.z = camRadius * Math.sin(camPhi) * Math.cos(camTheta);
    camera.lookAt(0, 0, 0);
  }
  updateCamera();

  const onPointerDown = (e) => {
    isDragging = true;
    dragDistance = 0;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    dragDistance += Math.hypot(dx, dy);
    camTheta -= dx * 0.007;
    camPhi = Math.max(0.25, Math.min(Math.PI - 0.25, camPhi - dy * 0.007));
    lastX = e.clientX;
    lastY = e.clientY;
    updateCamera();
  };
  const onPointerUp = () => {
    if (isDragging && dragDistance < 5 && selectedNodeId) {
      selectNode(null);
    }
    isDragging = false;
  };
  const onWheel = (e) => {
    e.preventDefault();
    camRadius = Math.max(5.5, Math.min(85.0, camRadius + e.deltaY * 0.016));
    updateCamera();
  };
  const onResize = () => {
    width = container.clientWidth || 800;
    height = container.clientHeight || 560;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', onResize);

  // Animation loop (60 FPS cap + automatic document.hidden pause)
  let disposed = false;
  let rafId = 0;
  let rateAccum = 0;
  let ambientAccum = 0;
  let elapsedTotal = 0;
  let lastFrameMs = 0;
  const projVec = new THREE.Vector3();
  const tmpCol = new THREE.Color();

  function animate(nowMs) {
    if (disposed) return;
    rafId = window.requestAnimationFrame(animate);
    if (document.hidden) return;
    if (nowMs - lastFrameMs < 15) return;
    const dt = Math.min(0.08, (nowMs - (lastFrameMs || nowMs)) / 1000);
    lastFrameMs = nowMs;
    elapsedTotal += dt;

    if (autoOrbit && !isDragging) {
      camTheta += dt * (0.10 + Math.min(0.32, coreMetrics.rate * 0.004));
      updateCamera();
    }

    if (coreNodeId && coreMetrics.rate > 0.5) {
      const rate = Math.min(26, Math.max(3, coreMetrics.rate * 0.5));
      rateAccum += dt * rate;
      const coreOutgoing = edgeList.filter((e) => e.from === coreNodeId || e.to === coreNodeId);
      while (rateAccum >= 1) {
        rateAccum -= 1;
        if (coreOutgoing.length > 0) {
          const edge = coreOutgoing[Math.floor(rand() * coreOutgoing.length)];
          const dst = edge.from === coreNodeId ? edge.to : edge.from;
          spawnPulseBurst(coreNodeId, dst, coreMetrics.color, {
            count: 4,
            latencyMs: Math.max(18, 90 - coreMetrics.rate),
            quietShock: rand() > 0.2,
            sparkCount: 8,
          });
        }
      }
    } else if (edgeList.length > 0) {
      ambientAccum += dt;
      if (ambientAccum >= 1.35) {
        ambientAccum = 0;
        const edge = edgeList[Math.floor(rand() * edgeList.length)];
        spawnPulseBurst(edge.from, edge.to, SIGNAL_PALETTE.cyan, {
          count: 8,
          latencyMs: 85,
          quietShock: true,
        });
      }
    }

    let clusterHeat = 0;
    for (const sm of Object.values(somaMeshes)) {
      clusterHeat += Math.max(sm.rxFlash, sm.txFlash);
    }
    if (cortexLines && cortexMat) {
      cortexLines.rotation.y += dt * (0.025 + clusterHeat * 0.02);
      cortexMat.opacity = Math.min(0.36, 0.13 + clusterHeat * 0.05);
    }
    if (starField) {
      starField.rotation.y -= dt * 0.014;
    }

    if (gyroGroup && gyroPlasma && gyroRing1 && gyroRing2 && gyroRate) {
      gyroPlasma.rotation.y -= dt * (1.2 + clusterHeat * 1.4 + coreMetrics.rate * 0.08);
      gyroPlasma.rotation.z += dt * (0.8 + clusterHeat * 0.9);
      gyroRing1.rotation.y += dt * (0.65 + coreMetrics.ring1 * 2.2 + clusterHeat * 0.6);
      gyroRing2.rotation.z -= dt * (0.55 + coreMetrics.ring2 * 1.8 + clusterHeat * 0.5);
      gyroRate.rotation.x += dt * (0.45 + Math.min(4.8, coreMetrics.rate * 0.09) + clusterHeat * 0.6);
      gyroRate.rotation.y += dt * (0.30 + Math.min(3.2, coreMetrics.rate * 0.06));
    }

    // Update sweeping organic nerve fascicles + bioluminescent varicosities
    if (axonColAttr) {
      const aArr = axonColAttr.array;
      const vArr = varicosityColAttr ? varicosityColAttr.array : null;
      const edgeDecay = Math.exp(-dt / 4.5);

      for (const tr of edgeList) {
        tr.heat = tr.heat > 0.005 ? tr.heat * edgeDecay : 0;

        for (let wi = tr.waves.length - 1; wi >= 0; wi--) {
          tr.waves[wi].t += tr.waves[wi].speed * dt;
          if (tr.waves[wi].t > 1.35) tr.waves.splice(wi, 1);
        }

        const focusDim = focusedEdges ? (focusedEdges.has(tr) ? 1.0 : 0.16) : 1.0;
        const h = tr.heat;
        const baseR = (IDLE_AXON.r + (tr.color.r - IDLE_AXON.r) * h * 0.95) * focusDim;
        const baseG = (IDLE_AXON.g + (tr.color.g - IDLE_AXON.g) * h * 0.95) * focusDim;
        const baseB = (IDLE_AXON.b + (tr.color.b - IDLE_AXON.b) * h * 0.95) * focusDim;

        const hasWaves = tr.waves.length > 0;
        for (let v = tr.startVertex; v < tr.startVertex + tr.count; v++) {
          let r = baseR;
          let g = baseG;
          let b = baseB;
          if (hasWaves) {
            const vp = axonParams[v];
            let peak = 0;
            for (let wi = 0; wi < tr.waves.length; wi++) {
              const w = tr.waves[wi];
              const wt = w.reverse ? 1.0 - w.t : w.t;
              const d = Math.abs(vp - wt);
              if (d < 0.16) {
                const inten = 1.0 - d / 0.16;
                if (inten > peak) peak = inten;
              }
            }
            if (peak > 0) {
              const wBoost = peak * peak * focusDim;
              r = Math.min(1.0, r + (1.0 - r) * wBoost);
              g = Math.min(1.0, g + (1.0 - g) * wBoost);
              b = Math.min(1.0, b + (1.0 - b) * wBoost);
            }
          }
          aArr[v * 3] = r;
          aArr[v * 3 + 1] = g;
          aArr[v * 3 + 2] = b;
        }

        // Ignite organic axonal varicosities in sequence as waves sweep past
        if (vArr) {
          for (let vi = 0; vi < tr.varParams.length; vi++) {
            const vt = tr.varParams[vi];
            let vPeak = 0;
            if (hasWaves) {
              for (let wi = 0; wi < tr.waves.length; wi++) {
                const w = tr.waves[wi];
                const wt = w.reverse ? 1.0 - w.t : w.t;
                const d = Math.abs(vt - wt);
                if (d < 0.14) {
                  const inten = 1.0 - d / 0.14;
                  if (inten > vPeak) vPeak = inten;
                }
              }
            }
            const breathe = 0.08 * (0.5 + 0.5 * Math.sin(elapsedTotal * 2.2 + vt * 8 + tr.varStart));
            const glow = Math.min(1.0, h * 0.65 + vPeak + breathe);
            tmpCol.copy(VARICOSITY_IDLE).lerp(tr.color, glow);
            if (vPeak > 0.3) tmpCol.lerp(WHITE_HOT, (vPeak - 0.3) * 1.35);
            tmpCol.multiplyScalar(focusDim);
            const idx = (tr.varStart + vi) * 3;
            vArr[idx] = tmpCol.r;
            vArr[idx + 1] = tmpCol.g;
            vArr[idx + 2] = tmpCol.b;
          }
        }
      }
      axonColAttr.needsUpdate = true;
      if (varicosityColAttr) varicosityColAttr.needsUpdate = true;
    }

    // Update somas, ignition-only coronas, cages, lush dendritic arbors & boutons
    if (dendriteColAttr && boutonColAttr) {
      const dArr = dendriteColAttr.array;
      const bColArr = boutonColAttr.array;

      for (const [id, sm] of Object.entries(somaMeshes)) {
        const node = nodeMap.get(id);
        if (!node) continue;
        const st = node.state;
        const focusDim = focusedNodes ? (focusedNodes.has(id) ? 1.0 : 0.20) : 1.0;

        sm.rxFlash = Math.max(0, sm.rxFlash - dt / 0.85);
        sm.txFlash = Math.max(0, sm.txFlash - dt / 0.75);
        if (sm.dendriteWave < 1.6) sm.dendriteWave += dt * 2.4;

        const fireLevel = Math.max(sm.rxFlash, sm.txFlash);
        const flare = st.status === 'offline' ? 0 : Math.max(fireLevel, st.load * 0.55);
        const wave = 0.5 + 0.5 * Math.sin(elapsedTotal * 2.8 + node.pos[0]);

        const spinMult = st.status === 'offline'
          ? 0.05
          : (0.25 + fireLevel * 4.2 + st.load * 1.4);
        sm.pts.rotation.y += dt * spinMult;
        sm.pts.rotation.x += dt * spinMult * 0.45;
        sm.cage.rotation.y -= dt * (spinMult * 1.35);
        sm.cage.rotation.z += dt * (spinMult * 0.85);

        const swell = 1.0 + wave * 0.05 + fireLevel * 0.42;
        sm.cage.scale.setScalar(swell * (1.0 + fireLevel * 0.18));

        const highPressure = st.status === 'err' || st.status === 'warn' || st.mem >= 0.85 || (st.temp != null && st.temp >= 75);
        const jitterAmp = highPressure ? 0.11 : (fireLevel * 0.075);
        const pAttr = sm.geo.attributes.position;
        const arr = pAttr.array;
        const base = sm.baseArr;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] = base[i] * swell + (jitterAmp ? (rand() - 0.5) * jitterAmp : 0);
          arr[i + 1] = base[i + 1] * swell + (jitterAmp ? (rand() - 0.5) * jitterAmp : 0);
          arr[i + 2] = base[i + 2] * swell + (jitterAmp ? (rand() - 0.5) * jitterAmp : 0);
        }
        pAttr.needsUpdate = true;

        const stageCol =
          st.status === 'offline'
            ? IDLE_DENDRITE
            : (st.status === 'err' || st.mem >= 0.92 || (st.temp != null && st.temp >= 80))
            ? SIGNAL_PALETTE.crimson
            : (st.status === 'warn' || st.mem >= 0.85 || (st.temp != null && st.temp >= 75))
            ? SIGNAL_PALETTE.amber
            : sm.flashColor;

        tmpCol.copy(IDLE_DENDRITE).lerp(stageCol, Math.min(1, st.status === 'offline' ? 0.15 : (0.45 + flare * 0.55)));
        if (fireLevel > 0.35 && st.status !== 'offline') {
          tmpCol.lerp(WHITE_HOT, (fireLevel - 0.35) * 1.15);
        }
        sm.mat.color.copy(tmpCol).multiplyScalar(focusDim);
        sm.mat.size = (node.core ? 0.145 : 0.11) * (1.0 + fireLevel * 0.55);

        // Zero-rest plasma corona: completely invisible at rest, subtle ignition bloom on peak fire
        sm.haloMat.color.copy(stageCol);
        if (fireLevel > 0.45) sm.haloMat.color.lerp(WHITE_HOT, (fireLevel - 0.45) * 0.95);
        sm.haloMat.opacity = fireLevel > 0.35 ? Math.min(0.65, (fireLevel - 0.35) * 0.95) * focusDim : 0.0;
        const haloSc = sm.baseHaloScale * (1.0 + fireLevel * 1.15);
        sm.halo.scale.set(haloSc, haloSc, 1);

        // Wireframe cage: completely invisible at rest, brief flare on strong firing
        sm.cageMat.color.copy(IDLE_DENDRITE).lerp(stageCol, Math.min(1, 0.25 + fireLevel * 0.75));
        if (fireLevel > 0.5) sm.cageMat.color.lerp(WHITE_HOT, (fireLevel - 0.5) * 0.8);
        sm.cageMat.opacity = fireLevel > 0.25 ? Math.min(0.75, (fireLevel - 0.25) * 0.95) * focusDim : 0.0;

        const ar = arborRanges[id];
        if (ar) {
          const dw = sm.dendriteWave;
          for (let v = ar.startVertex; v < ar.startVertex + ar.count; v++) {
            const vp = dendriteParams[v];
            const radialHit = dw < 1.5 ? Math.max(0, 1.0 - Math.abs(vp - dw) / 0.28) : 0;
            const bioRipple = 0.07 * (0.5 + 0.5 * Math.sin(elapsedTotal * 2.2 - vp * 5.0 + node.pos[2]));
            const mix = Math.min(1, flare * 0.68 + radialHit * 0.95 + bioRipple);
            let r = IDLE_DENDRITE.r + (stageCol.r - IDLE_DENDRITE.r) * mix;
            let g = IDLE_DENDRITE.g + (stageCol.g - IDLE_DENDRITE.g) * mix;
            let b = IDLE_DENDRITE.b + (stageCol.b - IDLE_DENDRITE.b) * mix;
            if (radialHit > 0.45) {
              const wh = (radialHit - 0.45) * 1.5;
              r = Math.min(1, r + (1 - r) * wh);
              g = Math.min(1, g + (1 - g) * wh);
              b = Math.min(1, b + (1 - b) * wh);
            }
            dArr[v * 3] = r * focusDim;
            dArr[v * 3 + 1] = g * focusDim;
            dArr[v * 3 + 2] = b * focusDim;
          }

          const tipHit = dw < 1.5 ? Math.max(0, 1.0 - Math.abs(1.0 - dw) / 0.32) : 0;
          const bMix = Math.min(1, flare * 0.84 + tipHit + wave * 0.14);
          tmpCol.copy(BOUTON_IDLE).lerp(stageCol, bMix);
          if (tipHit > 0.35 || fireLevel > 0.55) {
            tmpCol.lerp(WHITE_HOT, Math.max(tipHit, fireLevel) * 0.85);
          }
          tmpCol.multiplyScalar(focusDim);
          for (let bi = ar.boutonStart; bi < ar.boutonStart + ar.boutonCount; bi++) {
            bColArr[bi * 3] = tmpCol.r;
            bColArr[bi * 3 + 1] = tmpCol.g;
            bColArr[bi * 3 + 2] = tmpCol.b;
          }
        }

        // Projected 2D callout pin
        const pin = pinEls[id];
        if (pin) {
          projVec.set(...node.pos);
          projVec.y += node.radius * swell + 0.48;
          projVec.project(camera);
          if (projVec.z > 1) {
            pin.style.display = 'none';
          } else {
            pin.style.display = 'block';
            pin.style.left = `${((projVec.x * 0.5 + 0.5) * width).toFixed(1)}px`;
            pin.style.top = `${((-projVec.y * 0.5 + 0.5) * height).toFixed(1)}px`;
            const isFiring = fireLevel > 0.25;
            pin.classList.toggle('firing', isFiring);
            pin.classList.toggle('dimmed', Boolean(focusedNodes && !focusedNodes.has(id)));
            pin.classList.toggle('status-warn', st.status === 'warn');
            pin.classList.toggle('status-err', st.status === 'err');
            pin.classList.toggle('status-offline', st.status === 'offline');
            const tag = sm.rxFlash > 0.25 && sm.txFlash > 0.25
              ? ' [TX/RX]'
              : sm.rxFlash > 0.25
              ? ' [RX]'
              : sm.txFlash > 0.25
              ? ' [TX]'
              : '';
            pin.textContent = (pinBaseLabels[id] || node.label) + tag;
          }
        }
      }
      dendriteColAttr.needsUpdate = true;
      boutonColAttr.needsUpdate = true;
    }

    // Advance luminous comet-tail swarm
    pulsePos.fill(9999);
    pulseCol.fill(0);
    let writeIdx = 0;
    for (let i = activePulses.length - 1; i >= 0; i--) {
      const p = activePulses[i];
      p.t += p.speed * dt;
      if (p.t >= 1.0) {
        if (!p.firedRx) {
          p.firedRx = true;
          const dst = somaMeshes[p.toId];
          if (dst) {
            dst.rxFlash = 1.0;
            dst.dendriteWave = 0.0;
            dst.flashColor.copy(p.color);
          }
          if (rand() < 0.22) {
            spawnShockwaveTriad(p.toId, 'rx', p.color);
            spawnDischargeSparks(p.toId, p.color, 14);
          }
        }
        activePulses.splice(i, 1);
        continue;
      }
      if (p.t < 0) continue;
      for (let s = 0; s < TAIL_POINTS; s++) {
        const rawT = Math.max(0, p.t - s * 0.017);
        const evalT = p.reverse ? 1.0 - rawT : rawT;
        const pt = evalStrandPoint(p.strand, evalT, p.laneOffset || 0);
        const fade = Math.pow(1.0 - s / TAIL_POINTS, 1.35);
        const idx = writeIdx * 3;
        pulsePos[idx] = pt.x;
        pulsePos[idx + 1] = pt.y;
        pulsePos[idx + 2] = pt.z;
        if (s === 0) {
          pulseCol[idx] = 1.0;
          pulseCol[idx + 1] = 1.0;
          pulseCol[idx + 2] = 1.0;
        } else if (s === 1) {
          pulseCol[idx] = 0.55 + p.color.r * 0.45;
          pulseCol[idx + 1] = 0.55 + p.color.g * 0.45;
          pulseCol[idx + 2] = 0.55 + p.color.b * 0.45;
        } else {
          pulseCol[idx] = p.color.r * fade;
          pulseCol[idx + 1] = p.color.g * fade;
          pulseCol[idx + 2] = p.color.b * fade;
        }
        writeIdx++;
      }
    }
    pulseGeo.attributes.position.needsUpdate = true;
    pulseGeo.attributes.color.needsUpdate = true;

    // Advance radial discharge sparks
    sparkPos.fill(9999);
    sparkCol.fill(0);
    for (let i = activeSparks.length - 1; i >= 0; i--) {
      const sp = activeSparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        activeSparks.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-dt * 2.4);
      sp.vx *= drag; sp.vy *= drag; sp.vz *= drag;
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      const fade = 1.0 - sp.life / sp.maxLife;
      const idx = i * 3;
      sparkPos[idx] = sp.x;
      sparkPos[idx + 1] = sp.y;
      sparkPos[idx + 2] = sp.z;
      sparkCol[idx] = (0.4 + sp.color.r * 0.6) * fade;
      sparkCol[idx + 1] = (0.4 + sp.color.g * 0.6) * fade;
      sparkCol[idx + 2] = (0.4 + sp.color.b * 0.6) * fade;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;

    // Advance high-voltage bio-electric arcs
    for (let i = lightningArcs.length - 1; i >= 0; i--) {
      const arc = lightningArcs[i];
      arc.elapsed += dt;
      if (arc.elapsed >= arc.duration) {
        scene.remove(arc.line);
        arc.geo.dispose();
        arc.mat.dispose();
        lightningArcs.splice(i, 1);
        continue;
      }
      const prog = arc.elapsed / arc.duration;
      const flicker = 0.55 + 0.45 * Math.sin(elapsedTotal * 95 + i * 7);
      arc.mat.opacity = (1.0 - prog) * flicker;
    }

    // Advance 3-plane 3D shockwave triads
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.elapsed += dt;
      if (sw.elapsed < 0) {
        sw.mesh.visible = false;
        continue;
      }
      sw.mesh.visible = true;
      if (sw.elapsed >= sw.duration) {
        scene.remove(sw.mesh);
        sw.mesh.material.dispose();
        shockwaves.splice(i, 1);
        continue;
      }
      const prog = sw.elapsed / sw.duration;
      const sc = sw.type === 'tx'
        ? sw.baseR * (1.0 + prog * 2.7)
        : sw.baseR * (2.9 - prog * 1.9);
      sw.mesh.scale.set(sc, sc, sc);
      sw.mesh.rotation.z += dt * 1.4;
      sw.mesh.material.opacity = sw.type === 'tx' ? (1 - prog) * 0.92 : 0.25 + prog * 0.72;
    }

    renderer.render(scene, camera);
  }
  rafId = window.requestAnimationFrame(animate);

  return {
    setTopology,
    setSpread,
    getSpread: () => currentSpread,
    applyState,
    emitEvent,
    applyMessage,
    replayEvent(ev) {
      emitEvent(ev, { burstCount: 36, hopDelayMs: 220, latencyScale: 1.4, forceArc: true });
    },
    triggerSurge,
    selectNode,
    toggleOrbit() {
      autoOrbit = !autoOrbit;
      return autoOrbit;
    },
    resetView() {
      camRadius = defaultCam.radius;
      camTheta = defaultCam.theta;
      camPhi = defaultCam.phi;
      updateCamera();
    },
    getNodes() {
      return Array.from(nodeMap.values());
    },
    getEdges() {
      return edgeList.map((e) => ({ id: e.id, from: e.from, to: e.to, label: e.label }));
    },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      clearPendingTimers();
      clearTransientEffects();
      disposeGroup(worldGroup);
      glowTexture.dispose();
      shockUnitGeo.dispose();
      pulseGeo.dispose();
      pulseCloud.material.dispose();
      sparkGeo.dispose();
      sparkCloud.material.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    },
  };
}

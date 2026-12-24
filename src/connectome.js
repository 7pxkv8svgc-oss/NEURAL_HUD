/**
 * 3D Neuronal Connectome Engine (Domain-Agnostic, Zero-CDN)
 *
 * Pure ES module importing vendored `./vendor/three.module.min.js`.
 * Driven entirely by three JSON message types (`topology`, `state`, `event`):
 * - 3-generation fractal dendritic trees + terminal synaptic bouton clouds
 *   with radial outward lightning waves.
 * - Multi-strand helically braided axon bundles with BOTH 4.5s plasma
 *   afterglow AND traveling white-hot depolarization wavefronts.
 * - Bounded 2,000-particle 3D flying swarm with 10-point white-hot comet tails.
 * - Explosive TX/RX firing reactions: swell, spin boost, white-hot core
 *   ignition, spinning wireframe energy cages, orthogonal 3-plane 3D
 *   shockwave triads, radial discharge sparks, and projected `[TX]`/`[RX]` pins.
 * - Quad-axis counter-rotating reactor gyro rings (attached to whichever node
 *   sets `core: true`, or omitted if none) inside a pulsing geodesic shell.
 * - Smooth 60 FPS cap + automatic pause on `document.hidden`.
 */

import * as THREE from './vendor/three.module.min.js';
import { mulberry32, resolveNodePositions, computeBoundingRadius } from './layout.js';

const BG_VOID = new THREE.Color(0x03050a);
const BG_DENDRITIC = new THREE.Color(0x0f172a);
const IDLE_TISSUE = new THREE.Color(0x162542);
const V3_IDLE_TISSUE = new THREE.Color(0x334155);
const V3_IDLE_HIGHLIGHT = new THREE.Color(0x475569);
const V3_SIGNAL = {
  cyan:    new THREE.Color(0x22d3ee),
  amber:   new THREE.Color(0xf59e0b),
  crimson: new THREE.Color(0xf43f5e),
  emerald: new THREE.Color(0x10b981),
  violet:  new THREE.Color(0xa78bfa),
};
const COSMIC_TISSUE = new THREE.Color(0x1f3f7a);
const COSMIC_CORE = new THREE.Color(0xffcf82);
const CORTEX_LATTICE = new THREE.Color(0x13264a);
const BOUTON_IDLE = new THREE.Color(0x2d4e85);
const COSMIC_BOUTON = new THREE.Color(0xffb85c);
const WHITE_HOT = new THREE.Color(0xffffff);
const STREAM_TX_COLOR = new THREE.Color(0x00f0ff);
const STREAM_RX_COLOR = new THREE.Color(0xff4fd8);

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
const TRACT_STEPS = 22;
const STREAM_PER_EDGE = 16;
const STREAM_TAIL = 6;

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

function makeStarlightTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.18, 'rgba(255,244,220,0.72)');
  grad.addColorStop(0.45, 'rgba(255,210,150,0.20)');
  grad.addColorStop(1.0, 'rgba(255,210,150,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function mountConnectome(container, opts = {}) {
  const onNodeSelect = typeof opts.onNodeSelect === 'function' ? opts.onNodeSelect : () => {};
  let width = container.clientWidth || 800;
  let height = container.clientHeight || 560;

  const scene = new THREE.Scene();
  scene.background = BG_VOID.clone();
  scene.fog = new THREE.FogExp2(BG_VOID.getHex(), 0.024);

  let defaultCam = { radius: 13.4, theta: 0.16, phi: 1.18 };
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 180);
  let camRadius = defaultCam.radius;
  let camTheta = defaultCam.theta;
  let camPhi = defaultCam.phi;
  let autoOrbit = opts.autoOrbit !== false;
  let visualMode =
    opts.visualMode === 'dendritic' || opts.visualMode === 'neural' || opts.visualMode === 'cosmic'
      ? opts.visualMode
      : (opts.cosmicEnabled === false ? 'neural' : 'cosmic');
  let cosmicEnabled = visualMode === 'cosmic';
  let streamEnabled = opts.streamEnabled !== false;
  let streamIntensity = Number.isFinite(opts.streamIntensity)
    ? Math.max(0, Math.min(1.0, opts.streamIntensity))
    : 0.75;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
  renderer.setSize(width, height);
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const starlightTexture = makeStarlightTexture();

  // Projected 2D Callout Pin Overlay
  const pinLayer = document.createElement('div');
  pinLayer.className = 'pin-layer';
  container.appendChild(pinLayer);

  // Group holding topology-specific geometry so we can swap topologies cleanly
  let worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Persistent discharge spark buffer (reused across topology swaps)
  const sparkPos = new Float32Array(MAX_SPARKS * 3);
  const sparkCol = new Float32Array(MAX_SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkCloud = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sparkCloud.renderOrder = 7;
  scene.add(sparkCloud);

  // Live topology state
  let rand = mulberry32(20260101);
  let nodeMap = new Map();       // id -> node config + pos
  let edgeList = [];             // normalized edges
  let coreNodeId = null;         // node flagged `core: true`
  let coreMetrics = { ring1: 0.2, ring2: 0.5, rate: 0, color: SIGNAL_PALETTE.violet.clone() };
  let pinEls = {};
  let pinBaseLabels = {};
  let somaMeshes = {};
  let arborRanges = {};
  let tractRanges = {};
  let segParams = [];
  let colAttr = null;
  let boutonColAttr = null;
  let neuralMesh = null;
  let boutonCloud = null;
  let cortexLines = null;
  let cortexMat = null;
  let starField = null;
  let gyroGroup = null;
  let gyroPlasma = null;
  let gyroRing1 = null;
  let gyroRing2 = null;
  let gyroRate = null;
  let selectedNodeId = null;
  let streamParticles = [];
  let streamCloud = null;
  let streamMat = null;
  let streamPosAttr = null;
  let streamColAttr = null;
  let cosmicGroup = null;

  // Authentic v3 Dendritic Connectome layer (36/48-branch 2-gen arbors, 6-strand parallel ribbons, 120-ray horizon ring)
  let v3Group = null;
  let v3TissueColAttr = null;
  let v3ArborRanges = {};
  let v3TractRanges = {};
  let v3SomaClouds = {};
  let v3HorizonRing = null;
  let v3HorizonColAttr = null;
  let highlightedTracts = null;

  const activePulses = [];
  const activeSparks = [];
  const shockwaves = [];
  const pendingTimers = new Set();

  function scheduleTimeout(fn, delayMs) {
    const id = window.setTimeout(() => {
      pendingTimers.delete(id);
      if (!disposed) fn();
    }, delayMs);
    pendingTimers.add(id);
  }

  function clearPendingTimers() {
    for (const id of pendingTimers) {
      window.clearTimeout(id);
    }
    pendingTimers.clear();
  }

  function disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    scene.remove(group);
  }

  function clearShockwaves() {
    while (shockwaves.length > 0) {
      const sw = shockwaves.pop();
      scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      sw.mesh.material.dispose();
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
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.LineSegments(geo, mat);
  }

  function setTopology(topo) {
    if (!topo || !Array.isArray(topo.nodes) || topo.nodes.length === 0) return;

    clearPendingTimers();
    clearShockwaves();
    activePulses.length = 0;
    activeSparks.length = 0;
    sparkPos.fill(9999);
    sparkCol.fill(0);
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
    segParams = [];
    neuralMesh = null;
    boutonCloud = null;
    nodeMap = new Map();
    edgeList = [];
    gyroGroup = null;
    gyroPlasma = null;
    gyroRing1 = null;
    gyroRing2 = null;
    gyroRate = null;
    streamParticles = [];
    streamCloud = null;
    streamMat = null;
    streamPosAttr = null;
    streamColAttr = null;
    cosmicGroup = null;
    v3Group = null;
    v3TissueColAttr = null;
    v3ArborRanges = {};
    v3TractRanges = {};
    v3SomaClouds = {};
    v3HorizonRing = null;
    v3HorizonColAttr = null;
    highlightedTracts = null;

    const topoSeed = Number.isFinite(topo.seed) ? topo.seed : 20260101;
    rand = mulberry32(topoSeed);

    const posMap = resolveNodePositions(topo.nodes, topo.edges || [], topoSeed);
    const boundingR = computeBoundingRadius(posMap);
    const shellR = Math.max(7.8, boundingR * 1.32);

    defaultCam = {
      radius: Math.max(12.2, shellR * 1.68),
      theta: 0.16,
      phi: 1.18,
    };
    camRadius = defaultCam.radius;
    camTheta = defaultCam.theta;
    camPhi = defaultCam.phi;
    updateCamera();

    // Find core node (explicit `core: true`, or null if none)
    const coreDef = topo.nodes.find((n) => n.core === true) || null;
    coreNodeId = coreDef ? coreDef.id : null;

    // Build normalized nodeMap + 2D callout pins
    for (const raw of topo.nodes) {
      if (!raw || !raw.id) continue;
      const pos = posMap.get(raw.id) || [0, 0, 0];
      const radius = Number.isFinite(raw.radius) && raw.radius > 0
        ? raw.radius
        : (raw.core ? 1.04 : 0.56);
      const baseColor = resolveColor(raw.color, SIGNAL_PALETTE.cyan);
      const label = String(raw.label || raw.id);
      const node = {
        id: raw.id,
        label,
        group: String(raw.group || 'default'),
        core: Boolean(raw.core),
        radius,
        pos,
        color: baseColor,
        meta: { ...(raw.meta || {}) },
        state: {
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
      el.textContent = label;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectNode(node.id);
      });
      pinLayer.appendChild(el);
      pinEls[node.id] = el;
      pinBaseLabels[node.id] = label;
    }

    // 1. Geodesic Cortical Shell + Deep-Space Starfield
    const cortexGeo = new THREE.IcosahedronGeometry(shellR, 2);
    cortexMat = new THREE.LineBasicMaterial({
      color: CORTEX_LATTICE,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    cortexLines = new THREE.LineSegments(new THREE.WireframeGeometry(cortexGeo), cortexMat);
    cortexLines.visible = !cosmicEnabled;
    worldGroup.add(cortexLines);

    const starCount = 560;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const rr = shellR * (0.78 + rand() * 1.32);
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      starPos[i * 3] = rr * s * Math.cos(th);
      starPos[i * 3 + 1] = rr * u * 0.72;
      starPos[i * 3 + 2] = rr * s * Math.sin(th);
      const b = 0.3 + rand() * 0.65;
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

    // 2. Merged LineSegments: 3-Gen Fractal Dendrites + Multi-Strand Helical Axons
    const segPositions = [];
    const segColors = [];
    const boutonPositions = [];
    const boutonColors = [];

    for (const [id, node] of nodeMap.entries()) {
      const startV = segPositions.length / 3;
      const bStart = boutonPositions.length / 3;
      const origin = new THREE.Vector3(...node.pos);
      const branches = node.core ? 112 : 76;

      for (let b = 0; b < branches; b++) {
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const rr = Math.sqrt(Math.max(0, 1 - u * u));
        const dir = new THREE.Vector3(rr * Math.cos(th), u, rr * Math.sin(th));
        const len1 = node.radius * (0.78 + rand() * 0.7);
        const mid = origin.clone().addScaledVector(dir, len1);
        segPositions.push(origin.x, origin.y, origin.z, mid.x, mid.y, mid.z);
        segColors.push(
          IDLE_TISSUE.r, IDLE_TISSUE.g, IDLE_TISSUE.b,
          IDLE_TISSUE.r * 1.2, IDLE_TISSUE.g * 1.2, IDLE_TISSUE.b * 1.2
        );
        segParams.push(0.05, 0.38);

        const forks = node.core ? 2 : (rand() > 0.3 ? 2 : 1);
        for (let f = 0; f < forks; f++) {
          const fDir = dir
            .clone()
            .add(new THREE.Vector3((rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9))
            .normalize();
          const mid2 = mid.clone().addScaledVector(fDir, node.radius * (0.45 + rand() * 0.48));
          segPositions.push(mid.x, mid.y, mid.z, mid2.x, mid2.y, mid2.z);
          segColors.push(
            IDLE_TISSUE.r, IDLE_TISSUE.g, IDLE_TISSUE.b,
            IDLE_TISSUE.r * 0.85, IDLE_TISSUE.g * 0.85, IDLE_TISSUE.b * 0.85
          );
          segParams.push(0.38, 0.72);

          const tDir = fDir
            .clone()
            .add(new THREE.Vector3((rand() - 0.5) * 1.15, (rand() - 0.5) * 1.15, (rand() - 0.5) * 1.15))
            .normalize();
          const tip = mid2.clone().addScaledVector(tDir, node.radius * (0.28 + rand() * 0.35));
          segPositions.push(mid2.x, mid2.y, mid2.z, tip.x, tip.y, tip.z);
          segColors.push(
            IDLE_TISSUE.r * 0.7, IDLE_TISSUE.g * 0.7, IDLE_TISSUE.b * 0.7,
            IDLE_TISSUE.r * 0.4, IDLE_TISSUE.g * 0.4, IDLE_TISSUE.b * 0.4
          );
          segParams.push(0.72, 1.0);

          boutonPositions.push(tip.x, tip.y, tip.z);
          boutonColors.push(BOUTON_IDLE.r, BOUTON_IDLE.g, BOUTON_IDLE.b);
        }
      }

      arborRanges[id] = {
        startVertex: startV,
        count: segPositions.length / 3 - startV,
        boutonStart: bStart,
        boutonCount: boutonPositions.length / 3 - bStart,
      };
    }

    // Helically braided axon bundles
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
      const up = Math.abs(axis.y / Math.max(0.01, axis.length())) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0);
      const perp1 = new THREE.Vector3().crossVectors(axis, up).normalize();
      const perp2 = new THREE.Vector3().crossVectors(axis, perp1).normalize();

      const startV = segPositions.length / 3;
      const strands = [];

      for (let s = 0; s < strandCount; s++) {
        const phase = (s / strandCount) * Math.PI * 2;
        const amp = 0.1 + (s % 3) * 0.08;
        const arch = 0.38 + (s % 4) * 0.16;
        const c1 = pA.clone().lerp(pB, 0.33).addScaledVector(perp1, Math.cos(phase) * arch).addScaledVector(perp2, Math.sin(phase) * arch);
        const c2 = pA.clone().lerp(pB, 0.67).addScaledVector(perp1, Math.cos(phase + 1.5) * arch).addScaledVector(perp2, Math.sin(phase + 1.5) * arch);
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
          segPositions.push(prev.x, prev.y, prev.z, pt.x, pt.y, pt.z);
          segColors.push(
            IDLE_TISSUE.r, IDLE_TISSUE.g, IDLE_TISSUE.b,
            IDLE_TISSUE.r, IDLE_TISSUE.g, IDLE_TISSUE.b
          );
          segParams.push(t0, t1);
          prev = pt;
        }
      }

      const info = {
        id: edgeId,
        from: rawEdge.from,
        to: rawEdge.to,
        label: rawEdge.label || '',
        startVertex: startV,
        count: segPositions.length / 3 - startV,
        strands,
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

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segPositions), 3));
    colAttr = new THREE.BufferAttribute(new Float32Array(segColors), 3);
    lineGeo.setAttribute('color', colAttr);
    neuralMesh = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    worldGroup.add(neuralMesh);

    const boutonGeo = new THREE.BufferGeometry();
    boutonGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(boutonPositions), 3));
    boutonColAttr = new THREE.BufferAttribute(new Float32Array(boutonColors), 3);
    boutonGeo.setAttribute('color', boutonColAttr);
    boutonCloud = new THREE.Points(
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

    // 2B. Continuous Toggleable TX/RX Filament Particle Stream
    if (edgeList.length > 0) {
      for (const tr of edgeList) {
        for (let k = 0; k < STREAM_PER_EDGE; k++) {
          const isRx = k % 2 === 1;
          const strand = tr.strands[k % tr.strands.length];
          streamParticles.push({
            tract: tr,
            strand,
            isRx,
            t: rand(),
            speed: 0.22 + rand() * 0.24,
          });
        }
      }
      const totalStreamVerts = streamParticles.length * STREAM_TAIL;
      const sPos = new Float32Array(totalStreamVerts * 3);
      const sCol = new Float32Array(totalStreamVerts * 3);
      const streamGeo = new THREE.BufferGeometry();
      streamPosAttr = new THREE.BufferAttribute(sPos, 3);
      streamColAttr = new THREE.BufferAttribute(sCol, 3);
      streamGeo.setAttribute('position', streamPosAttr);
      streamGeo.setAttribute('color', streamColAttr);
      streamMat = new THREE.PointsMaterial({
        size: 0.08 + streamIntensity * 0.141,
        vertexColors: true,
        transparent: true,
        opacity: streamIntensity * 0.66,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      streamCloud = new THREE.Points(streamGeo, streamMat);
      streamCloud.renderOrder = 7;
      streamCloud.frustumCulled = false;
      streamCloud.visible = streamEnabled && streamIntensity > 0.01;
      worldGroup.add(streamCloud);
    }

    // 2C. Toggleable Large-Scale Cosmic Web Layer (dark-matter filaments, voids, golden superclusters)
    cosmicGroup = new THREE.Group();
    const cRand = mulberry32((topoSeed ^ 0x51a7c0de) >>> 0);
    const webPos = [];
    const webCol = [];
    const dustPos = [];
    const dustCol = [];
    const haloPos = [];
    const haloCol = [];

    // Carve 5 dark cosmic voids in the outer shell so filaments frame realistic empty pockets
    const voids = [];
    for (let v = 0; v < 5; v++) {
      const u = cRand() * 2 - 1;
      const th = (v / 5) * Math.PI * 2 + cRand() * 0.7;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const vr = shellR * (0.85 + cRand() * 0.35);
      voids.push({
        pos: new THREE.Vector3(vr * s * Math.cos(th), vr * u * 0.65, vr * s * Math.sin(th)),
        r: shellR * (0.34 + cRand() * 0.14),
      });
    }

    // Generate outer background galaxy cluster junctions avoiding the dark voids
    const anchors = [];
    let attempts = 0;
    while (anchors.length < 52 && attempts < 500) {
      attempts++;
      const u = cRand() * 2 - 1;
      const th = cRand() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const rr = shellR * (0.76 + cRand() * 0.92);
      const pt = new THREE.Vector3(rr * s * Math.cos(th), rr * u * 0.72, rr * s * Math.sin(th));
      if (voids.some((vd) => pt.distanceTo(vd.pos) < vd.r)) continue;
      anchors.push(pt);
    }

    const webSapphire = new THREE.Color(0x28559e);
    const webViolet = new THREE.Color(0x4c3c8a);
    const webSilver = new THREE.Color(0x7ca2d6);
    const goldHot = new THREE.Color(0xffc978);
    const amberDeep = new THREE.Color(0xff9c3b);
    const pearl = new THREE.Color(0xfff3de);

    function addCosmicFilament(p1, p2, strandsN, dim = 1.0) {
      const axis = p2.clone().sub(p1);
      const len = Math.max(0.5, axis.length());
      const upV = Math.abs(axis.y / len) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const q1 = new THREE.Vector3().crossVectors(axis, upV).normalize();
      const q2 = new THREE.Vector3().crossVectors(axis, q1).normalize();

      for (let s = 0; s < strandsN; s++) {
        const ang = (s / strandsN) * Math.PI * 2 + cRand() * 0.9;
        const bow = len * (0.12 + cRand() * 0.14);
        const c1 = p1.clone().lerp(p2, 0.33).addScaledVector(q1, Math.cos(ang) * bow).addScaledVector(q2, Math.sin(ang) * bow);
        const c2 = p1.clone().lerp(p2, 0.67).addScaledVector(q1, Math.cos(ang + 1.1) * bow).addScaledVector(q2, Math.sin(ang + 1.1) * bow);
        const curve = new THREE.CubicBezierCurve3(p1, c1, c2, p2);

        const baseC = (s % 3 === 0 ? webSapphire : s % 3 === 1 ? webViolet : webSilver).clone().multiplyScalar(dim);
        const steps = 10;
        let prev = p1.clone();
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const pt = curve.getPoint(t);
          // Brighter near junctions, gossamer faint in mid-filament
          const endGlow = 0.55 + 0.45 * Math.pow(Math.abs(t - 0.5) * 2, 1.4);
          webPos.push(prev.x, prev.y, prev.z, pt.x, pt.y, pt.z);
          webCol.push(
            baseC.r * endGlow, baseC.g * endGlow, baseC.b * endGlow,
            baseC.r * endGlow, baseC.g * endGlow, baseC.b * endGlow
          );
          prev = pt;
        }

        // Bead tiny galaxies / star clusters along the dark-matter filament
        const beads = 5;
        for (let b = 0; b < beads; b++) {
          const bt = 0.08 + cRand() * 0.84;
          const pt = curve.getPoint(bt);
          const jitter = 0.22;
          dustPos.push(
            pt.x + (cRand() - 0.5) * jitter,
            pt.y + (cRand() - 0.5) * jitter,
            pt.z + (cRand() - 0.5) * jitter
          );
          const dc = cRand() < 0.55 ? goldHot : (cRand() < 0.6 ? pearl : webSilver);
          const br = (0.35 + cRand() * 0.65) * dim;
          dustCol.push(dc.r * br, dc.g * br, dc.b * br);
        }
      }
    }

    // Connect each background cluster anchor to its 3 nearest neighbors
    const seenPairs = new Set();
    for (let i = 0; i < anchors.length; i++) {
      const dists = [];
      for (let j = 0; j < anchors.length; j++) {
        if (i === j) continue;
        dists.push({ j, d: anchors[i].distanceTo(anchors[j]) });
      }
      dists.sort((a, b) => a.d - b.d);
      for (let k = 0; k < Math.min(3, dists.length); k++) {
        const j = dists[k].j;
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        addCosmicFilament(anchors[i], anchors[j], 3, 0.55);
      }
      // Warm golden supercluster halo at each background junction
      haloPos.push(anchors[i].x, anchors[i].y, anchors[i].z);
      const hc = cRand() < 0.65 ? amberDeep : goldHot;
      const hb = 0.28 + cRand() * 0.42;
      haloCol.push(hc.r * hb, hc.g * hb, hc.b * hb);
    }

    // Weave foreground neurons into the cosmic web + bead starlight along active axon tracts
    for (const node of nodeMap.values()) {
      const np = new THREE.Vector3(...node.pos);
      const near = anchors
        .map((ap, idx) => ({ ap, idx, d: np.distanceTo(ap) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const nItem of near) {
        addCosmicFilament(np, nItem.ap, 2, 0.42);
      }
      // Soft golden galactic core glow around each real foreground node
      haloPos.push(np.x, np.y, np.z);
      haloCol.push(goldHot.r * 0.52, goldHot.g * 0.52, goldHot.b * 0.52);
    }

    // Scatter luminous golden-white galaxy beads densely along foreground axon bundles
    for (const tr of edgeList) {
      for (let k = 0; k < 28; k++) {
        const rawT = cRand();
        // Bias slightly toward node intersections like real supercluster filaments
        const biasedT = rawT < 0.5 ? Math.pow(rawT * 2, 1.35) * 0.5 : 1.0 - Math.pow((1.0 - rawT) * 2, 1.35) * 0.5;
        const strand = tr.strands[k % tr.strands.length];
        const pt = evalStrandPoint(strand, biasedT);
        dustPos.push(
          pt.x + (cRand() - 0.5) * 0.28,
          pt.y + (cRand() - 0.5) * 0.28,
          pt.z + (cRand() - 0.5) * 0.28
        );
        const dc = cRand() < 0.5 ? amberDeep : (cRand() < 0.65 ? goldHot : pearl);
        const br = 0.45 + cRand() * 0.55;
        dustCol.push(dc.r * br, dc.g * br, dc.b * br);
      }
    }

    const webGeo = new THREE.BufferGeometry();
    webGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(webPos), 3));
    webGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(webCol), 3));
    const cosmicWebLines = new THREE.LineSegments(
      webGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cosmicWebLines.renderOrder = 1;
    cosmicGroup.add(cosmicWebLines);

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dustPos), 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(dustCol), 3));
    const cosmicDustCloud = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        size: 0.14,
        map: starlightTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        alphaTest: 0.01,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cosmicDustCloud.renderOrder = 2;
    cosmicDustCloud.frustumCulled = false;
    cosmicGroup.add(cosmicDustCloud);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(haloPos), 3));
    haloGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(haloCol), 3));
    const cosmicHaloCloud = new THREE.Points(
      haloGeo,
      new THREE.PointsMaterial({
        size: 1.45,
        map: starlightTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.46,
        alphaTest: 0.01,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cosmicHaloCloud.renderOrder = 2;
    cosmicHaloCloud.frustumCulled = false;
    cosmicGroup.add(cosmicHaloCloud);

    cosmicGroup.visible = cosmicEnabled;
    worldGroup.add(cosmicGroup);

    // 2D. Authentic v3 Dendritic Connectome Layer (exact 36/48 2-gen arbors, 6-strand parallel ribbons, 120-ray horizon ring)
    v3Group = new THREE.Group();
    const v3Rand = mulberry32(20261218 ^ topoSeed);
    const v3Pos = [];
    const v3Col = [];

    for (const [id, node] of nodeMap.entries()) {
      const startV = v3Pos.length / 3;
      const origin = new THREE.Vector3(...node.pos);
      const branches = node.core ? 48 : 36;
      for (let b = 0; b < branches; b++) {
        const u = v3Rand() * 2 - 1;
        const th = v3Rand() * Math.PI * 2;
        const r = Math.sqrt(Math.max(0, 1 - u * u));
        const dir = new THREE.Vector3(r * Math.cos(th), u, r * Math.sin(th));
        const len1 = node.radius * (0.9 + v3Rand() * 0.75);
        const mid = origin.clone().addScaledVector(dir, len1);
        v3Pos.push(origin.x, origin.y, origin.z, mid.x, mid.y, mid.z);
        v3Col.push(V3_IDLE_TISSUE.r, V3_IDLE_TISSUE.g, V3_IDLE_TISSUE.b, V3_IDLE_TISSUE.r, V3_IDLE_TISSUE.g, V3_IDLE_TISSUE.b);

        const forkDir = dir.clone()
          .add(new THREE.Vector3((v3Rand() - 0.5) * 0.7, (v3Rand() - 0.5) * 0.7, (v3Rand() - 0.5) * 0.7))
          .normalize();
        const tip = mid.clone().addScaledVector(forkDir, node.radius * (0.45 + v3Rand() * 0.55));
        v3Pos.push(mid.x, mid.y, mid.z, tip.x, tip.y, tip.z);
        v3Col.push(
          V3_IDLE_TISSUE.r, V3_IDLE_TISSUE.g, V3_IDLE_TISSUE.b,
          V3_IDLE_TISSUE.r * 0.6, V3_IDLE_TISSUE.g * 0.6, V3_IDLE_TISSUE.b * 0.6
        );
      }
      v3ArborRanges[id] = { startVertex: startV, count: v3Pos.length / 3 - startV };
    }

    // 6-strand parallel-sweeping curved axon ribbons
    const V3_STRANDS = 6;
    const V3_SEGS = 18;
    for (const edge of edgeList) {
      const nodeA = nodeMap.get(edge.from);
      const nodeB = nodeMap.get(edge.to);
      if (!nodeA || !nodeB) continue;
      const startV = v3Pos.length / 3;
      const pa = new THREE.Vector3(...nodeA.pos);
      const pb = new THREE.Vector3(...nodeB.pos);
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const mainLift = new THREE.Vector3(0, 0.85, (v3Rand() - 0.5) * 0.8);

      for (let s = 0; s < V3_STRANDS; s++) {
        const spread = new THREE.Vector3((v3Rand() - 0.5) * 0.42, (v3Rand() - 0.5) * 0.42, (v3Rand() - 0.5) * 0.42);
        const c = new THREE.CubicBezierCurve3(
          pa,
          pa.clone().lerp(mid, 0.5).add(mainLift).add(spread),
          pb.clone().lerp(mid, 0.5).add(mainLift).add(spread),
          pb
        );
        const pts = c.getPoints(V3_SEGS);
        for (let i = 0; i < pts.length - 1; i++) {
          v3Pos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
          v3Col.push(V3_IDLE_TISSUE.r, V3_IDLE_TISSUE.g, V3_IDLE_TISSUE.b, V3_IDLE_TISSUE.r, V3_IDLE_TISSUE.g, V3_IDLE_TISSUE.b);
        }
      }
      const v3Info = {
        from: edge.from,
        to: edge.to,
        startVertex: startV,
        count: v3Pos.length / 3 - startV,
        decayUntil: 0,
        decayMs: 85000,
        color: V3_SIGNAL.cyan.clone(),
      };
      v3TractRanges[`${edge.from}->${edge.to}`] = v3Info;
      if (!v3TractRanges[`${edge.to}->${edge.from}`]) {
        v3TractRanges[`${edge.to}->${edge.from}`] = v3Info;
      }
    }

    const v3TissueGeo = new THREE.BufferGeometry();
    v3TissueGeo.setAttribute('position', new THREE.Float32BufferAttribute(v3Pos, 3));
    v3TissueColAttr = new THREE.Float32BufferAttribute(v3Col, 3);
    v3TissueGeo.setAttribute('color', v3TissueColAttr);
    const v3TissueLines = new THREE.LineSegments(
      v3TissueGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    v3Group.add(v3TissueLines);

    // 120-ray Radial Horizon Ring around core node (if any)
    if (coreNodeId && nodeMap.has(coreNodeId)) {
      const cNode = nodeMap.get(coreNodeId);
      const KV_RAYS = 120;
      const kvPos = new Float32Array(KV_RAYS * 2 * 3);
      const kvCol = new Float32Array(KV_RAYS * 2 * 3);
      const rScale = Math.max(0.8, cNode.radius / 0.95);
      for (let i = 0; i < KV_RAYS; i++) {
        const ang = (i / KV_RAYS) * Math.PI * 2;
        const r0 = 1.28 * rScale;
        const r1 = (1.62 + (i % 3 === 0 ? 0.14 : 0.0)) * rScale;
        const idx = i * 6;
        kvPos[idx] = Math.cos(ang) * r0; kvPos[idx + 1] = Math.sin(ang) * r0 * 0.35; kvPos[idx + 2] = Math.sin(ang) * r0;
        kvPos[idx + 3] = Math.cos(ang) * r1; kvPos[idx + 4] = Math.sin(ang) * r1 * 0.35; kvPos[idx + 5] = Math.sin(ang) * r1;
        kvCol[idx] = V3_IDLE_TISSUE.r; kvCol[idx + 1] = V3_IDLE_TISSUE.g; kvCol[idx + 2] = V3_IDLE_TISSUE.b;
        kvCol[idx + 3] = V3_IDLE_TISSUE.r; kvCol[idx + 4] = V3_IDLE_TISSUE.g; kvCol[idx + 5] = V3_IDLE_TISSUE.b;
      }
      const kvGeo = new THREE.BufferGeometry();
      kvGeo.setAttribute('position', new THREE.BufferAttribute(kvPos, 3));
      v3HorizonColAttr = new THREE.BufferAttribute(kvCol, 3);
      kvGeo.setAttribute('color', v3HorizonColAttr);
      v3HorizonRing = new THREE.LineSegments(
        kvGeo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      v3HorizonRing.position.set(...cNode.pos);
      v3Group.add(v3HorizonRing);
    }

    // Airy v3 Point-Cloud Somas (48 pts normal / 90 pts core)
    for (const [id, node] of nodeMap.entries()) {
      const nPts = node.core ? 90 : 48;
      const basePts = new Float32Array(nPts * 3);
      const curPts = new Float32Array(nPts * 3);
      for (let i = 0; i < nPts; i++) {
        const u = v3Rand() * 2 - 1;
        const th = v3Rand() * Math.PI * 2;
        const rad = node.radius * (0.45 + v3Rand() * 0.55);
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        basePts[i * 3] = rad * s * Math.cos(th);
        basePts[i * 3 + 1] = rad * u;
        basePts[i * 3 + 2] = rad * s * Math.sin(th);
      }
      curPts.set(basePts);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(curPts, 3));
      const mat = new THREE.PointsMaterial({
        color: V3_IDLE_HIGHLIGHT.clone(),
        size: node.core ? 0.14 : 0.10,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pts = new THREE.Points(geo, mat);
      pts.position.set(...node.pos);
      pts.renderOrder = 5;
      v3Group.add(pts);
      v3SomaClouds[id] = { pts, geo, mat, basePts };
    }

    v3Group.visible = visualMode === 'dendritic';
    worldGroup.add(v3Group);

    // 3. Luminous Point-Cloud Somas + Per-Node Spinning Wireframe Energy Cages
    for (const [id, node] of nodeMap.entries()) {
      const ptsCount = node.core ? 360 : 160;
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
        color: node.core ? node.color.clone() : node.color.clone().lerp(IDLE_TISSUE, 0.35),
        size: node.core ? 0.145 : 0.11,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pts = new THREE.Points(geo, mat);
      pts.position.set(...node.pos);
      pts.renderOrder = 5;
      worldGroup.add(pts);

      const cageGeo = new THREE.WireframeGeometry(new THREE.OctahedronGeometry(node.radius * 0.92, 1));
      const cageMat = new THREE.LineBasicMaterial({
        color: IDLE_TISSUE.clone(),
        transparent: true,
        opacity: 0.22,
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
      const rScale = Math.max(0.8, cNode.radius / 1.04);
      gyroGroup = new THREE.Group();
      gyroGroup.position.set(...cNode.pos);
      gyroPlasma = makeGyroRing(1.32 * rScale, 48, 0xffffff);
      gyroRing1 = makeGyroRing(1.62 * rScale, 64, 0x00f0ff);
      gyroRing2 = makeGyroRing(1.94 * rScale, 48, 0x00ff9d);
      gyroRate = makeGyroRing(2.28 * rScale, 40, 0xc85cff);
      gyroPlasma.rotation.x = Math.PI * 0.45;
      gyroRing2.rotation.x = Math.PI * 0.30;
      gyroRate.rotation.z = Math.PI * 0.28;
      gyroGroup.add(gyroPlasma, gyroRing1, gyroRing2, gyroRate);
      worldGroup.add(gyroGroup);
    }
  }

  function spawnDischargeSparks(nodeId, color, count = 20) {
    const node = nodeMap.get(nodeId);
    if (!node) return;
    for (let i = 0; i < count; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const spd = 1.6 + rand() * 2.8;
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
        old.mesh.geometry.dispose();
        old.mesh.material.dispose();
      }
      const segs = 40;
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: pIdx === 0 ? WHITE_HOT.clone().lerp(color, 0.45) : color.clone(),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.LineLoop(geo, mat);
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

  function evalStrandPoint(strand, t) {
    const env = Math.sin(t * Math.PI);
    const twist = strand.phase + t * Math.PI * 3.5;
    return strand.curve
      .getPoint(t)
      .addScaledVector(strand.perp1, Math.cos(twist) * strand.amp * env)
      .addScaledVector(strand.perp2, Math.sin(twist) * strand.amp * env);
  }

  function makeFallbackStrand(aNode, bNode) {
    const pA = new THREE.Vector3(...aNode.pos);
    const pB = new THREE.Vector3(...bNode.pos);
    const mid = pA.clone().lerp(pB, 0.5);
    mid.y += 0.7;
    const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
    return {
      curve,
      phase: 0,
      amp: 0.14,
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
    } else {
      strands = [makeFallbackStrand(aNode, bNode)];
    }

    // Also light up the v3 Dendritic Connectome ribbon decay trail
    const v3Tr = v3TractRanges[`${a}->${b}`];
    if (v3Tr) {
      const nowMs = performance.now();
      const isCrit = col.r > 0.85 && col.g < 0.3;
      v3Tr.decayMs = isCrit ? 120000 : 85000;
      v3Tr.decayUntil = nowMs + v3Tr.decayMs;
      v3Tr.color.copy(col);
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

    for (let k = 0; k < count; k++) {
      const strand = strands[k % strands.length];
      activePulses.push({
        fromId: a,
        toId: b,
        strand,
        reverse,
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
          count: 34,
          latencyMs: 30,
          intensity: 1.25,
          sparkCount: 24,
        });
      }, idx * 55);
    });
  }

  function selectNode(id) {
    selectedNodeId = id || null;
    for (const [nid, el] of Object.entries(pinEls)) {
      el.classList.toggle('selected', nid === selectedNodeId);
    }
    onNodeSelect(selectedNodeId, selectedNodeId ? nodeMap.get(selectedNodeId) || null : null);
  }

  // Camera controls
  let isDragging = false;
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
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerMove = (e) => {
    if (!isDragging) return;
    camTheta -= (e.clientX - lastX) * 0.007;
    camPhi = Math.max(0.25, Math.min(Math.PI - 0.25, camPhi - (e.clientY - lastY) * 0.007));
    lastX = e.clientX;
    lastY = e.clientY;
    updateCamera();
  };
  const onPointerUp = () => { isDragging = false; };
  const onWheel = (e) => {
    e.preventDefault();
    camRadius = Math.max(4.8, Math.min(36.0, camRadius + e.deltaY * 0.01));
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
      camTheta += dt * (0.11 + Math.min(0.38, coreMetrics.rate * 0.005));
      updateCamera();
    }

    // Continuous core stream pulses when core.rate > 0.5
    if (coreNodeId && coreMetrics.rate > 0.5) {
      const rate = Math.min(28, Math.max(3, coreMetrics.rate * 0.55));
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
      // Subtle ambient firing so an idle graph stays alive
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

    // Total firing heat drives shell & gyro reactor speed
    let clusterHeat = 0;
    for (const sm of Object.values(somaMeshes)) {
      clusterHeat += Math.max(sm.rxFlash, sm.txFlash);
    }
    const isDendritic = visualMode === 'dendritic';
    const isCosmic = visualMode === 'cosmic';

    // Mode-specific backdrop, atmosphere, and framing layers
    const targetBg = isDendritic ? BG_DENDRITIC : BG_VOID;
    scene.background.copy(targetBg);
    scene.fog.color.copy(targetBg);
    scene.fog.density = isDendritic ? 0.0 : 0.024;

    if (v3Group) v3Group.visible = isDendritic;
    if (neuralMesh) neuralMesh.visible = !isDendritic;
    if (boutonCloud) boutonCloud.visible = !isDendritic;
    if (gyroGroup) gyroGroup.visible = !isDendritic;

    if (cortexLines && cortexMat) {
      cortexLines.visible = visualMode === 'neural';
      cortexLines.rotation.y += dt * (0.03 + clusterHeat * 0.025);
      cortexMat.opacity = Math.min(0.42, 0.14 + clusterHeat * 0.06);
    }
    if (cosmicGroup) {
      cosmicGroup.visible = isCosmic;
    }
    if (starField) {
      starField.visible = !isDendritic;
      starField.rotation.y -= dt * 0.016;
    }

    if (gyroGroup && gyroPlasma && gyroRing1 && gyroRing2 && gyroRate && !isDendritic) {
      gyroPlasma.rotation.y -= dt * (1.2 + clusterHeat * 1.4 + coreMetrics.rate * 0.08);
      gyroPlasma.rotation.z += dt * (0.8 + clusterHeat * 0.9);
      gyroRing1.rotation.y += dt * (0.65 + coreMetrics.ring1 * 2.2 + clusterHeat * 0.6);
      gyroRing2.rotation.z -= dt * (0.55 + coreMetrics.ring2 * 1.8 + clusterHeat * 0.5);
      gyroRate.rotation.x += dt * (0.45 + Math.min(4.8, coreMetrics.rate * 0.09) + clusterHeat * 0.6);
      gyroRate.rotation.y += dt * (0.30 + Math.min(3.2, coreMetrics.rate * 0.06));
    }

    // Update authentic v3 Dendritic Connectome visuals when active
    if (isDendritic && v3TissueColAttr) {
      if (v3HorizonRing && v3HorizonColAttr) {
        v3HorizonRing.rotation.y += (0.002 + Math.min(0.025, coreMetrics.rate / 2200.0));
        const KV_RAYS = 120;
        const litRays = Math.round(Math.max(0, Math.min(1, coreMetrics.ring1)) * KV_RAYS);
        const kvActiveCol = coreMetrics.ring1 >= 0.85 ? V3_SIGNAL.amber : V3_SIGNAL.cyan;
        const kvArr = v3HorizonColAttr.array;
        for (let i = 0; i < KV_RAYS; i++) {
          const c = i < litRays ? kvActiveCol : V3_IDLE_TISSUE;
          const idx = i * 6;
          kvArr[idx] = c.r; kvArr[idx + 1] = c.g; kvArr[idx + 2] = c.b;
          kvArr[idx + 3] = c.r; kvArr[idx + 4] = c.g; kvArr[idx + 5] = c.b;
        }
        v3HorizonColAttr.needsUpdate = true;
      }

      const v3Arr = v3TissueColAttr.array;
      const dimFactor = highlightedTracts ? 0.22 : 1.0;

      for (const [id, range] of Object.entries(v3ArborRanges)) {
        const node = nodeMap.get(id);
        const s = v3SomaClouds[id];
        if (!node || !s) continue;
        const st = node.state;
        const warn = st.status === 'warn' || (st.temp != null && st.temp >= 75) || st.mem >= 0.85;
        const hot = st.status === 'err' || (st.temp != null && st.temp >= 82) || st.mem >= 0.94 || node.core;
        const energy = Math.min(1.0, st.load * 0.85);
        const baseCol = hot
          ? V3_SIGNAL.crimson
          : (warn ? V3_SIGNAL.amber : V3_IDLE_TISSUE.clone().lerp(V3_SIGNAL.cyan, energy * 0.65));

        for (let v = range.startVertex; v < range.startVertex + range.count; v++) {
          v3Arr[v * 3] = baseCol.r * dimFactor;
          v3Arr[v * 3 + 1] = baseCol.g * dimFactor;
          v3Arr[v * 3 + 2] = baseCol.b * dimFactor;
        }

        const scale = 1.0 + Math.min(0.42, st.mem * 0.42);
        s.pts.scale.setScalar(scale);
        s.mat.color.copy(baseCol);
        if (st.mem > 0.85) {
          const posAttr = s.geo.getAttribute('position');
          for (let i = 0; i < posAttr.count; i++) {
            posAttr.array[i * 3] = s.basePts[i * 3] + (Math.sin(nowMs * 0.04 + i) * 0.055);
            posAttr.array[i * 3 + 1] = s.basePts[i * 3 + 1] + (Math.cos(nowMs * 0.05 + i) * 0.055);
            posAttr.array[i * 3 + 2] = s.basePts[i * 3 + 2] + (Math.sin(nowMs * 0.03 + i * 2) * 0.055);
          }
          posAttr.needsUpdate = true;
        }
      }

      const seenV3 = new Set();
      for (const info of Object.values(v3TractRanges)) {
        if (seenV3.has(info)) continue;
        seenV3.add(info);
        const k1 = `${info.from}->${info.to}`;
        const k2 = `${info.to}->${info.from}`;
        const isHoverHit = highlightedTracts && (highlightedTracts.has(k1) || highlightedTracts.has(k2));
        let c = V3_IDLE_TISSUE.clone().multiplyScalar(dimFactor);
        if (isHoverHit) {
          c = V3_SIGNAL.cyan.clone();
        } else if (info.decayUntil > nowMs) {
          const frac = Math.max(0, (info.decayUntil - nowMs) / info.decayMs);
          c = V3_IDLE_TISSUE.clone().lerp(info.color, frac).multiplyScalar(dimFactor);
        }
        for (let v = info.startVertex; v < info.startVertex + info.count; v++) {
          v3Arr[v * 3] = c.r;
          v3Arr[v * 3 + 1] = c.g;
          v3Arr[v * 3 + 2] = c.b;
        }
      }
      v3TissueColAttr.needsUpdate = true;
    }

    // Update braided axon tracts (4.5s plasma afterglow + white-hot wavefronts)
    const restTissue = isCosmic ? COSMIC_TISSUE : IDLE_TISSUE;
    const restBouton = isCosmic ? COSMIC_BOUTON : BOUTON_IDLE;
    if (colAttr && boutonColAttr) {
      const colArr = colAttr.array;
      const edgeDecay = Math.exp(-dt / 4.5);
      for (const tr of edgeList) {
        tr.heat = tr.heat > 0.005 ? tr.heat * edgeDecay : 0;

        for (let wi = tr.waves.length - 1; wi >= 0; wi--) {
          tr.waves[wi].t += tr.waves[wi].speed * dt;
          if (tr.waves[wi].t > 1.35) tr.waves.splice(wi, 1);
        }

        const h = tr.heat;
        const baseR = restTissue.r + (tr.color.r - restTissue.r) * h * 0.95;
        const baseG = restTissue.g + (tr.color.g - restTissue.g) * h * 0.95;
        const baseB = restTissue.b + (tr.color.b - restTissue.b) * h * 0.95;

        const hasWaves = tr.waves.length > 0;
        for (let v = tr.startVertex; v < tr.startVertex + tr.count; v++) {
          let r = baseR;
          let g = baseG;
          let b = baseB;
          if (hasWaves) {
            const vp = segParams[v];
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
              const wBoost = peak * peak;
              r = Math.min(1.0, r + (1.0 - r) * wBoost);
              g = Math.min(1.0, g + (1.0 - g) * wBoost);
              b = Math.min(1.0, b + (1.0 - b) * wBoost);
            }
          }
          colArr[v * 3] = r;
          colArr[v * 3 + 1] = g;
          colArr[v * 3 + 2] = b;
        }
      }

      // Update somas, cages, radial dendritic lightning waves & boutons
      const bColArr = boutonColAttr.array;
      for (const [id, sm] of Object.entries(somaMeshes)) {
        const node = nodeMap.get(id);
        if (!node) continue;
        const st = node.state;

        sm.rxFlash = Math.max(0, sm.rxFlash - dt / 0.85);
        sm.txFlash = Math.max(0, sm.txFlash - dt / 0.75);
        if (sm.dendriteWave < 1.6) sm.dendriteWave += dt * 2.4;

        const fireLevel = Math.max(sm.rxFlash, sm.txFlash);
        const flare = st.status === 'offline' ? 0 : Math.max(fireLevel, st.load * 0.55);
        const wave = 0.5 + 0.5 * Math.sin(elapsedTotal * 3.0 + node.pos[0]);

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

        sm.pts.visible = !isDendritic;
        sm.cage.visible = !isDendritic;

        const stageCol =
          st.status === 'offline'
            ? restTissue
            : (st.status === 'err' || st.mem >= 0.92 || (st.temp != null && st.temp >= 80))
            ? SIGNAL_PALETTE.crimson
            : (st.status === 'warn' || st.mem >= 0.85 || (st.temp != null && st.temp >= 75))
            ? SIGNAL_PALETTE.amber
            : (isCosmic && fireLevel < 0.25 ? COSMIC_CORE : sm.flashColor);

        tmpCol.copy(restTissue).lerp(stageCol, Math.min(1, st.status === 'offline' ? 0.15 : (0.45 + flare * 0.55)));
        if (fireLevel > 0.35 && st.status !== 'offline') {
          tmpCol.lerp(WHITE_HOT, (fireLevel - 0.35) * 1.15);
        }
        sm.mat.color.copy(tmpCol);
        sm.mat.size = (node.core ? 0.145 : 0.11) * (1.0 + fireLevel * 0.55);

        sm.cageMat.color.copy(restTissue).lerp(stageCol, Math.min(1, 0.25 + fireLevel * 0.75));
        if (fireLevel > 0.5) sm.cageMat.color.lerp(WHITE_HOT, (fireLevel - 0.5) * 0.8);
        sm.cageMat.opacity = Math.min(0.95, (st.status === 'offline' ? 0.08 : 0.18) + fireLevel * 0.78);

        const ar = arborRanges[id];
        if (ar) {
          const dw = sm.dendriteWave;
          for (let v = ar.startVertex; v < ar.startVertex + ar.count; v++) {
            const vp = segParams[v];
            const radialHit = dw < 1.5 ? Math.max(0, 1.0 - Math.abs(vp - dw) / 0.28) : 0;
            const mix = Math.min(1, flare * 0.7 + radialHit * 0.95 + wave * 0.1);
            let r = restTissue.r + (stageCol.r - restTissue.r) * mix;
            let g = restTissue.g + (stageCol.g - restTissue.g) * mix;
            let b = restTissue.b + (stageCol.b - restTissue.b) * mix;
            if (radialHit > 0.45) {
              const wh = (radialHit - 0.45) * 1.5;
              r = Math.min(1, r + (1 - r) * wh);
              g = Math.min(1, g + (1 - g) * wh);
              b = Math.min(1, b + (1 - b) * wh);
            }
            colArr[v * 3] = r;
            colArr[v * 3 + 1] = g;
            colArr[v * 3 + 2] = b;
          }

          const tipHit = dw < 1.5 ? Math.max(0, 1.0 - Math.abs(1.0 - dw) / 0.32) : 0;
          const bMix = Math.min(1, flare * 0.85 + tipHit + wave * 0.15);
          tmpCol.copy(restBouton).lerp(stageCol, bMix);
          if (tipHit > 0.35 || fireLevel > 0.55) {
            tmpCol.lerp(WHITE_HOT, Math.max(tipHit, fireLevel) * 0.85);
          }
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
          projVec.y += node.radius * swell + 0.38;
          projVec.project(camera);
          if (projVec.z > 1) {
            pin.style.display = 'none';
          } else {
            pin.style.display = 'block';
            pin.style.left = `${((projVec.x * 0.5 + 0.5) * width).toFixed(1)}px`;
            pin.style.top = `${((-projVec.y * 0.5 + 0.5) * height).toFixed(1)}px`;
            const isFiring = fireLevel > 0.25;
            pin.classList.toggle('firing', isFiring);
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
      colAttr.needsUpdate = true;
      boutonColAttr.needsUpdate = true;
    }

    // Advance invisible arrival timers for event hops (triggers RX soma ignition;
    // filament wavefronts handle event visuals, while streamCloud handles toggleable particles)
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
          if (rand() < 0.18) {
            spawnShockwaveTriad(p.toId, 'rx', p.color);
            spawnDischargeSparks(p.toId, p.color, 12);
          }
        }
        activePulses.splice(i, 1);
      }
    }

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

    // Advance 3-plane 3D shockwave triads
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.elapsed += dt;
      if (sw.elapsed < 0) {
        sw.mesh.visible = false;
        continue;
      }
      sw.mesh.visible = !isDendritic;
      if (sw.elapsed >= sw.duration) {
        scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
        shockwaves.splice(i, 1);
        continue;
      }
      const prog = sw.elapsed / sw.duration;
      const sc = sw.type === 'tx'
        ? sw.baseR * (1.0 + prog * 2.5)
        : sw.baseR * (2.8 - prog * 1.8);
      sw.mesh.scale.set(sc, sc, sc);
      sw.mesh.rotation.z += dt * 1.4;
      sw.mesh.material.opacity = sw.type === 'tx' ? (1 - prog) * 0.92 : 0.25 + prog * 0.72;
    }

    // Advance continuous toggleable TX/RX filament particle stream
    if (streamCloud && streamPosAttr && streamColAttr && streamMat) {
      const showStream = streamEnabled && streamIntensity > 0.01;
      streamCloud.visible = showStream;
      if (showStream) {
        // Rescaled so 100% (1.0) matches the calibrated 65% peak with smooth 0..100% granularity
        streamMat.size = 0.08 + streamIntensity * 0.141;
        streamMat.opacity = streamIntensity * 0.66;
        const sPos = streamPosAttr.array;
        const sCol = streamColAttr.array;
        const brightBoost = 0.15 + streamIntensity * 0.69;
        const whiteMix = 0.24 * streamIntensity;
        let sWrite = 0;

        for (let i = 0; i < streamParticles.length; i++) {
          const sp = streamParticles[i];
          const heatMult = 1.0 + sp.tract.heat * 0.65;
          sp.t = (sp.t + sp.speed * heatMult * dt) % 1.0;
          const baseCol = sp.isRx ? STREAM_RX_COLOR : STREAM_TX_COLOR;

          for (let seg = 0; seg < STREAM_TAIL; seg++) {
            const rawT = sp.t - seg * 0.016;
            const wrappedT = rawT < 0 ? rawT + 1.0 : rawT;
            const evalT = sp.isRx ? 1.0 - wrappedT : wrappedT;
            const pt = evalStrandPoint(sp.strand, evalT);
            const fade = Math.pow(1.0 - seg / STREAM_TAIL, 1.45) * brightBoost;
            const idx = sWrite * 3;
            sPos[idx] = pt.x;
            sPos[idx + 1] = pt.y;
            sPos[idx + 2] = pt.z;

            if (seg === 0) {
              sCol[idx] = Math.min(1.0, (baseCol.r + (1.0 - baseCol.r) * (0.28 + whiteMix)) * brightBoost);
              sCol[idx + 1] = Math.min(1.0, (baseCol.g + (1.0 - baseCol.g) * (0.28 + whiteMix)) * brightBoost);
              sCol[idx + 2] = Math.min(1.0, (baseCol.b + (1.0 - baseCol.b) * (0.28 + whiteMix)) * brightBoost);
            } else {
              sCol[idx] = Math.min(1.0, baseCol.r * fade);
              sCol[idx + 1] = Math.min(1.0, baseCol.g * fade);
              sCol[idx + 2] = Math.min(1.0, baseCol.b * fade);
            }
            sWrite++;
          }
        }
        streamPosAttr.needsUpdate = true;
        streamColAttr.needsUpdate = true;
      }
    }

    renderer.render(scene, camera);
  }
  rafId = window.requestAnimationFrame(animate);

  return {
    setTopology,
    applyState,
    emitEvent,
    applyMessage,
    replayEvent(ev) {
      emitEvent(ev, { burstCount: 36, hopDelayMs: 220, latencyScale: 1.4 });
    },
    highlightEvent(ev) {
      if (!ev || !Array.isArray(ev.path) || ev.path.length < 2) {
        highlightedTracts = null;
        return;
      }
      highlightedTracts = new Set();
      for (let i = 0; i < ev.path.length - 1; i++) {
        highlightedTracts.add(`${ev.path[i]}->${ev.path[i + 1]}`);
      }
    },
    clearHighlight() {
      highlightedTracts = null;
    },
    triggerSurge,
    selectNode,
    toggleOrbit() {
      autoOrbit = !autoOrbit;
      return autoOrbit;
    },
    toggleStream() {
      streamEnabled = !streamEnabled;
      return streamEnabled;
    },
    toggleCosmic() {
      cosmicEnabled = !cosmicEnabled;
      visualMode = cosmicEnabled ? 'cosmic' : 'neural';
      return cosmicEnabled;
    },
    setCosmicEnabled(enabled) {
      cosmicEnabled = Boolean(enabled);
      visualMode = cosmicEnabled ? 'cosmic' : 'neural';
      return cosmicEnabled;
    },
    getCosmicEnabled() {
      return cosmicEnabled;
    },
    setVisualMode(mode) {
      const next = mode === 'dendritic' || mode === 'neural' || mode === 'cosmic' ? mode : 'cosmic';
      visualMode = next;
      cosmicEnabled = next === 'cosmic';
      return visualMode;
    },
    getVisualMode() {
      return visualMode;
    },
    setStreamEnabled(enabled) {
      streamEnabled = Boolean(enabled);
      return streamEnabled;
    },
    getStreamEnabled() {
      return streamEnabled;
    },
    setStreamIntensity(val) {
      const next = Math.max(0, Math.min(1.0, Number(val)));
      streamIntensity = Number.isFinite(next) ? next : 0.75;
      return streamIntensity;
    },
    getStreamIntensity() {
      return streamIntensity;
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
      clearShockwaves();
      disposeGroup(worldGroup);
      starlightTexture.dispose();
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

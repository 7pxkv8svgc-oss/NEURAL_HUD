/**
 * Deterministic 3D layout helper for Connectome topologies.
 *
 * Uses explicit node `pos: [x, y, z]` whenever provided (scaled by `spread`).
 * Nodes without `pos` are arranged deterministically into a wide, intimate,
 * organic two-hemisphere brain silhouette so nodes fill the viewport without
 * stacking on top of each other.
 */

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

/**
 * Resolve 3D coordinates for every node in a topology message.
 * Returns a Map<nodeId, [x, y, z]>.
 *
 * @param {Array} nodes
 * @param {Array} edges
 * @param {number} seed
 * @param {number} spread  Spatial expansion multiplier (default 1.0)
 */
export function resolveNodePositions(nodes, edges = [], seed = 20260101, spread = 1.0) {
  const sp = Number.isFinite(spread) && spread > 0 ? spread : 1.0;
  const positions = new Map();
  const autoNodes = [];

  for (const node of nodes) {
    if (Array.isArray(node.pos) && node.pos.length === 3 && node.pos.every(Number.isFinite)) {
      positions.set(node.id, [
        round2(Number(node.pos[0]) * sp),
        round2(Number(node.pos[1]) * sp),
        round2(Number(node.pos[2]) * sp),
      ]);
    } else if (node.core) {
      positions.set(node.id, [0, 0, 0]);
    } else {
      autoNodes.push(node);
    }
  }

  if (autoNodes.length === 0) {
    return positions;
  }

  // Group non-core unpositioned nodes by `group`
  const groups = new Map();
  for (const node of autoNodes) {
    const g = String(node.group || 'default');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(node);
  }

  const groupKeys = Array.from(groups.keys()).sort();
  const rand = mulberry32(Number.isFinite(seed) ? seed : hashString(groupKeys.join('|')));
  const groupCount = groupKeys.length;
  const hasCore = nodes.some((n) => n.core);

  // Intimate brain scale (~1.25x original) with clean non-overlapping clearance
  const densityScale = Math.max(1.0, Math.sqrt(nodes.length / 10));
  const minDist = 3.05 * sp;
  const coreClearance = 3.55 * sp;

  // Spread groups across a wide horizontal cortical ellipsoid (X wide, Y/Z balanced)
  const rx = (hasCore ? 5.8 : 4.8) * densityScale * sp;
  const ry = 2.55 * densityScale * sp;
  const rz = 2.35 * densityScale * sp;

  if (groupCount === 1) {
    const list = groups.get(groupKeys[0]);
    list.forEach((node, idx) => {
      const y = list.length === 1 ? 0 : 1 - (idx / (list.length - 1)) * 2;
      const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const golden = idx * 2.399963229728653;
      positions.set(node.id, [
        round2(Math.cos(golden) * rAtY * rx),
        round2(y * ry),
        round2(Math.sin(golden) * rAtY * rz),
      ]);
    });
  } else {
    // Assign each group a distinct horizontal/lobar sector so the brain spans wide across X
    groupKeys.forEach((gKey, gIdx) => {
      const list = groups.get(gKey);
      // Map groups cleanly around left/right/upper-lower lobes
      const baseAngle =
        groupCount === 2
          ? (gIdx === 0 ? Math.PI : 0)
          : (gIdx / groupCount) * Math.PI * 2 + Math.PI * 0.12;

      const cx = Math.cos(baseAngle) * rx * 0.86;
      const cz = Math.sin(baseAngle) * rz * 0.85;

      list.forEach((node, idx) => {
        const n = list.length;
        const frac = n === 1 ? 0.5 : idx / (n - 1);
        const fan = (frac - 0.5) * 1.45;
        const localAngle = baseAngle + fan * 0.52;
        const radial = (0.76 + (idx % 2) * 0.28 + rand() * 0.14);
        const x = Math.cos(localAngle) * rx * radial;
        const y = ((frac - 0.5) * 2.0 + (rand() - 0.5) * 0.45) * ry * 0.92;
        const z = (cz * 0.55) + Math.sin(localAngle + idx * 1.1) * rz * 0.85;
        positions.set(node.id, [round2(x), round2(y), round2(z)]);
      });
    });
  }

  // Deterministic clearance-enforcing repulsion pass (keeps nodes airy & non-overlapping)
  const allIds = Array.from(positions.keys());
  const coreIds = new Set(nodes.filter((n) => n.core).map((n) => n.id));
  const fixed = new Set(
    nodes
      .filter((n) => (Array.isArray(n.pos) && n.pos.length === 3) || n.core)
      .map((n) => n.id)
  );

  for (let iter = 0; iter < 40; iter++) {
    for (let i = 0; i < allIds.length; i++) {
      for (let j = i + 1; j < allIds.length; j++) {
        const idA = allIds[i];
        const idB = allIds[j];
        const a = positions.get(idA);
        const b = positions.get(idB);
        let dx = b[0] - a[0];
        let dy = b[1] - a[1];
        let dz = b[2] - a[2];
        let d = Math.hypot(dx, dy, dz);
        if (d < 0.001) {
          dx = 0.2;
          dy = 0.1;
          dz = 0.1;
          d = Math.hypot(dx, dy, dz);
        }
        const reqDist = (coreIds.has(idA) || coreIds.has(idB)) ? coreClearance : minDist;
        if (d < reqDist) {
          const push = (reqDist - d) * 0.35;
          const ux = dx / d;
          const uy = dy / d;
          const uz = dz / d;
          if (!fixed.has(idA)) {
            a[0] = round2(a[0] - ux * push);
            a[1] = round2(a[1] - uy * push);
            a[2] = round2(a[2] - uz * push);
          }
          if (!fixed.has(idB)) {
            b[0] = round2(b[0] + ux * push);
            b[1] = round2(b[1] + uy * push);
            b[2] = round2(b[2] + uz * push);
          }
        }
      }
    }
  }

  return positions;
}

/**
 * Compute bounding radius of a set of positions so the geodesic shell
 * and camera distance automatically frame any topology.
 */
export function computeBoundingRadius(positions) {
  let maxR = 5.0;
  for (const [x, y, z] of positions.values()) {
    const r = Math.hypot(x, y, z);
    if (r > maxR) maxR = r;
  }
  return maxR;
}

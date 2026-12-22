/**
 * Deterministic 3D layout helper for Connectome topologies.
 *
 * Uses explicit node `pos: [x, y, z]` whenever provided (scaled by `spread`).
 * Nodes without `pos` are arranged deterministically by `group` into balanced
 * hemispheres / shells with clearance-aware repulsion so dendritic coronas
 * never swallow connecting axon tracts.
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
  let maxRadius = 0.6;

  for (const node of nodes) {
    const r = Number.isFinite(node.radius) && node.radius > 0
      ? node.radius
      : (node.core ? 1.04 : 0.56);
    if (r > maxRadius) maxRadius = r;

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

  // Adaptive clearance scales with node count and max dendritic radius
  const densityScale = Math.max(1.0, Math.sqrt(nodes.length / 8));
  const minDist = Math.max(4.6, maxRadius * 4.8) * sp;
  const coreClearance = Math.max(5.8, maxRadius * 6.0) * sp;

  if (groupCount === 1) {
    const list = groups.get(groupKeys[0]);
    const shellR = (hasCore ? Math.max(7.8, 5.6 + list.length * 0.45) : Math.max(6.8, 4.8 + list.length * 0.45)) * densityScale * sp;
    list.forEach((node, idx) => {
      const y = list.length === 1 ? 0 : 1 - (idx / (list.length - 1)) * 2;
      const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const golden = idx * 2.399963229728653;
      const x = Math.cos(golden) * rAtY * shellR;
      const z = Math.sin(golden) * rAtY * shellR * 0.78;
      positions.set(node.id, [round2(x), round2(y * shellR * 0.62), round2(z)]);
    });
  } else {
    // Distribute group centroids evenly around azimuth with generous radial spacing
    groupKeys.forEach((gKey, gIdx) => {
      const list = groups.get(gKey);
      const angle =
        groupCount === 2
          ? (gIdx === 0 ? Math.PI : 0)
          : (gIdx / groupCount) * Math.PI * 2 + (Math.PI / 6);
      const dist = (hasCore
        ? Math.max(8.4, 7.2 + Math.min(4.2, list.length * 0.42))
        : Math.max(7.2, 6.0 + Math.min(3.8, list.length * 0.4))) * densityScale * sp;

      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist * 0.82;

      const clusterSpan = Math.max(3.2, Math.min(6.4, 2.2 + list.length * 0.78)) * sp;
      list.forEach((node, idx) => {
        const n = list.length;
        if (n === 1) {
          positions.set(node.id, [round2(cx), round2((rand() - 0.5) * 1.4 * sp), round2(cz)]);
          return;
        }
        const frac = idx / Math.max(1, n - 1);
        const y = (frac - 0.5) * clusterSpan * 1.65;
        const theta = idx * 2.399963229728653 + (gIdx * 0.9);
        const rad = (1.85 + (idx % 3) * 0.95) * sp;
        const x = cx + Math.cos(theta) * rad * 0.88;
        const z = cz + Math.sin(theta) * rad * 1.15;
        positions.set(node.id, [round2(x), round2(y), round2(z)]);
      });
    });
  }

  // Deterministic clearance-enforcing repulsion pass
  const allIds = Array.from(positions.keys());
  const coreIds = new Set(nodes.filter((n) => n.core).map((n) => n.id));
  const fixed = new Set(
    nodes
      .filter((n) => (Array.isArray(n.pos) && n.pos.length === 3) || n.core)
      .map((n) => n.id)
  );

  for (let iter = 0; iter < 36; iter++) {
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
          const push = (reqDist - d) * 0.34;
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
  let maxR = 6.5;
  for (const [x, y, z] of positions.values()) {
    const r = Math.hypot(x, y, z);
    if (r > maxR) maxR = r;
  }
  return maxR;
}

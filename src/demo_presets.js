/**
 * Built-in client-side demo presets & simulator (zero backend required).
 * Allows opening src/index.html directly or deploying to GitHub Pages
 * with an immediately live 3D connectome.
 */

export const DEMO_PRESETS = {
  homelab: {
    key: 'homelab',
    name: 'Demo: Homelab LAN',
    topology: {
      type: 'topology',
      id: 'homelab-lan',
      label: 'Homelab LAN',
      seed: 20260401,
      nodes: [
        { id: 'core-sw',   label: 'CORE SWITCH',   group: 'core',    core: true, radius: 1.04, color: 'cyan',    meta: { role: 'L3 Backbone', link: '10GbE' } },
        { id: 'gateway',   label: 'FIREWALL GW',   group: 'edge',    radius: 0.56, color: 'amber',   meta: { role: 'WAN / VPN' } },
        { id: 'dns',       label: 'DNS RESOLVER',  group: 'edge',    radius: 0.48, color: 'cyan',    meta: { role: 'Recursive DNS' } },
        { id: 'proxy',     label: 'REV PROXY',     group: 'edge',    radius: 0.54, color: 'emerald', meta: { role: 'TLS Termination' } },
        { id: 'nas',       label: 'ZFS NAS',       group: 'storage', radius: 0.66, color: 'cyan',    meta: { role: 'RAIDZ2 Pool', bay: '8-bay' } },
        { id: 'backup',    label: 'OFFSITE SYNC',  group: 'storage', radius: 0.50, color: 'emerald', meta: { role: 'Encrypted Snapshots' } },
        { id: 'worker-a',  label: 'COMPUTE-01',    group: 'compute', radius: 0.62, color: 'violet',  meta: { role: 'VM Host', cores: 16 } },
        { id: 'worker-b',  label: 'COMPUTE-02',    group: 'compute', radius: 0.58, color: 'violet',  meta: { role: 'Containers', cores: 12 } },
        { id: 'media',     label: 'MEDIA SRV',     group: 'compute', radius: 0.54, color: 'cyan',    meta: { role: 'Transcode Node' } },
        { id: 'monitor',   label: 'METRICS DB',    group: 'storage', radius: 0.52, color: 'amber',   meta: { role: 'Time-Series + Alerts' } },
      ],
      edges: [
        { from: 'gateway',  to: 'core-sw',  strands: 12, label: 'Uplink' },
        { from: 'gateway',  to: 'dns',      strands: 8,  label: 'UDP/53' },
        { from: 'gateway',  to: 'proxy',    strands: 10, label: 'HTTPS' },
        { from: 'proxy',    to: 'core-sw',  strands: 10, label: 'Ingress' },
        { from: 'core-sw',  to: 'worker-a', strands: 12, label: '10GbE' },
        { from: 'core-sw',  to: 'worker-b', strands: 12, label: '10GbE' },
        { from: 'core-sw',  to: 'nas',      strands: 12, label: 'NFS/SMB' },
        { from: 'core-sw',  to: 'media',    strands: 10, label: 'Stream' },
        { from: 'nas',      to: 'backup',   strands: 8,  label: 'Replicate' },
        { from: 'worker-a', to: 'nas',      strands: 10, label: 'iSCSI' },
        { from: 'worker-b', to: 'monitor',  strands: 8,  label: 'Scrape' },
        { from: 'core-sw',  to: 'monitor',  strands: 8,  label: 'SNMP' },
        { from: 'media',    to: 'nas',      strands: 10, label: 'Library' },
      ],
    },
    events: [
      { path: ['gateway', 'proxy', 'core-sw', 'worker-a'], kind: 'cyan',    latency_ms: 28, label: 'HTTPS ingress -> worker-a' },
      { path: ['gateway', 'dns', 'core-sw'],               kind: 'cyan',    latency_ms: 19, label: 'DNS lookup cache miss' },
      { path: ['worker-a', 'nas', 'backup'],               kind: 'emerald', latency_ms: 64, label: 'Snapshot replication OK' },
      { path: ['worker-b', 'monitor'],                     kind: 'amber',   latency_ms: 32, label: 'Telemetry scrape batch' },
      { path: ['media', 'nas', 'core-sw', 'gateway'],      kind: 'violet',  latency_ms: 41, label: '4K stream segment' },
      { path: ['core-sw', 'worker-b', 'monitor'],          kind: 'crimson', latency_ms: 78, label: 'Container OOM restart' },
      { path: ['core-sw', 'monitor'],                      kind: 'amber',   latency_ms: 24, label: 'SNMP port counters' },
    ],
  },

  microservices: {
    key: 'microservices',
    name: 'Demo: Microservices',
    topology: {
      type: 'topology',
      id: 'microservices-mesh',
      label: 'Microservices Mesh',
      seed: 20260711,
      nodes: [
        { id: 'api-gw',   label: 'API GATEWAY', group: 'core',     core: true, radius: 1.04, pos: [ 0.0,  0.0,  0.0], color: 'cyan',    meta: { tier: 'edge', mesh: 'v2' } },
        { id: 'auth',     label: 'AUTH SVC',    group: 'identity', radius: 0.56, pos: [-3.4,  1.8,  0.8], color: 'emerald', meta: { replicas: 3 } },
        { id: 'catalog',  label: 'CATALOG API', group: 'identity', radius: 0.58, pos: [-4.6, -0.4,  1.4], color: 'cyan',    meta: { replicas: 4 } },
        { id: 'search',   label: 'SEARCH IDX',  group: 'identity', radius: 0.54, pos: [-3.9,  2.1, -1.6], color: 'violet',  meta: { shards: 6 } },
        { id: 'cache',    label: 'REDIS CACHE', group: 'identity', radius: 0.52, pos: [-4.8, -1.7, -1.2], color: 'amber',   meta: { hit_rate: '94%' } },
        { id: 'orders',   label: 'ORDERS SVC',  group: 'domain',   radius: 0.60, pos: [ 3.7,  1.6,  0.9], color: 'cyan',    meta: { replicas: 3 } },
        { id: 'payments', label: 'PAYMENTS',    group: 'domain',   radius: 0.58, pos: [ 4.5, -1.2,  1.2], color: 'amber',   meta: { pci: 'scoped' } },
        { id: 'queue',    label: 'EVENT BUS',   group: 'domain',   radius: 0.56, pos: [ 3.9,  0.1, -1.8], color: 'violet',  meta: { partitions: 12 } },
        { id: 'postgres', label: 'POSTGRES DB', group: 'domain',   radius: 0.64, pos: [ 5.4,  1.9, -0.8], color: 'emerald', meta: { role: 'primary' } },
        { id: 'notify',   label: 'NOTIFIER',    group: 'domain',   radius: 0.46, pos: [ 5.1, -2.0, -1.0], color: 'cyan',    meta: { channels: 'email,hook' } },
      ],
      edges: [
        { from: 'api-gw',   to: 'auth',     strands: 12, label: 'JWT Verify' },
        { from: 'api-gw',   to: 'catalog',  strands: 12, label: 'gRPC' },
        { from: 'api-gw',   to: 'orders',   strands: 12, label: 'REST' },
        { from: 'catalog',  to: 'search',   strands: 10, label: 'Query' },
        { from: 'catalog',  to: 'cache',    strands: 10, label: 'GET' },
        { from: 'orders',   to: 'payments', strands: 10, label: 'Charge' },
        { from: 'orders',   to: 'queue',    strands: 10, label: 'Publish' },
        { from: 'orders',   to: 'postgres', strands: 12, label: 'SQL TX' },
        { from: 'payments', to: 'queue',    strands: 8,  label: 'Receipt' },
        { from: 'queue',    to: 'notify',   strands: 8,  label: 'Dispatch' },
        { from: 'auth',     to: 'cache',    strands: 8,  label: 'Session' },
        { from: 'api-gw',   to: 'queue',    strands: 8,  label: 'Audit' },
      ],
    },
    events: [
      { path: ['api-gw', 'auth', 'cache'],               kind: 'emerald', latency_ms: 18, label: 'GET /session (HIT)' },
      { path: ['api-gw', 'catalog', 'search'],           kind: 'violet',  latency_ms: 36, label: 'POST /search (12 hits)' },
      { path: ['api-gw', 'orders', 'postgres'],          kind: 'cyan',    latency_ms: 42, label: 'POST /v1/orders (201)' },
      { path: ['api-gw', 'orders', 'payments', 'queue'], kind: 'amber',   latency_ms: 58, label: 'Charge authorized -> bus' },
      { path: ['queue', 'notify'],                       kind: 'cyan',    latency_ms: 27, label: 'Webhook delivered' },
      { path: ['orders', 'payments'],                    kind: 'crimson', latency_ms: 88, label: 'Payment retry timeout' },
      { path: ['api-gw', 'catalog', 'cache'],            kind: 'emerald', latency_ms: 16, label: 'GET /items/:id (200)' },
    ],
  },
};

export function createDemoSimulator(presetKey, onMessage) {
  const preset = DEMO_PRESETS[presetKey] || DEMO_PRESETS.homelab;
  let stateTimer = null;
  let eventTimer = null;
  let seq = 0;

  function emitState() {
    const nodes = {};
    for (const n of preset.topology.nodes) {
      const baseLoad = n.core ? 0.45 : 0.25;
      const load = Math.min(0.95, Math.max(0.08, baseLoad + Math.random() * 0.42));
      const mem = Math.min(0.94, Math.max(0.18, 0.3 + Math.random() * 0.56));
      const temp = Math.round(42 + load * 34 + Math.random() * 4);
      const status = mem > 0.90 || temp > 78 ? 'warn' : 'ok';
      nodes[n.id] = {
        load: Number(load.toFixed(2)),
        mem: Number(mem.toFixed(2)),
        temp,
        status,
        badge: `${Math.round(load * 100)}% · ${temp}C`,
      };
    }

    onMessage({
      type: 'state',
      ts: new Date().toISOString(),
      core: {
        ring1: Number((0.25 + Math.random() * 0.65).toFixed(2)),
        ring2: Number((0.35 + Math.random() * 0.55).toFixed(2)),
        rate: Number((8 + Math.random() * 18).toFixed(1)),
        color: presetKey === 'microservices' ? 'violet' : 'cyan',
      },
      nodes,
    });
  }

  function emitRandomEvent() {
    const pool = preset.events;
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    seq += 1;
    onMessage({
      type: 'event',
      id: `${preset.key}-${seq}`,
      ts: new Date().toISOString(),
      path: tpl.path.slice(),
      kind: tpl.kind,
      intensity: tpl.kind === 'crimson' ? 1.35 : 0.95 + Math.random() * 0.35,
      latency_ms: Math.max(12, Math.round(tpl.latency_ms * (0.75 + Math.random() * 0.5))),
      label: tpl.label,
    });
  }

  return {
    start() {
      onMessage(preset.topology);
      emitState();
      emitRandomEvent();
      stateTimer = window.setInterval(emitState, 1800);
      eventTimer = window.setInterval(emitRandomEvent, 1150);
    },
    stop() {
      if (stateTimer != null) window.clearInterval(stateTimer);
      if (eventTimer != null) window.clearInterval(eventTimer);
      stateTimer = null;
      eventTimer = null;
    },
  };
}

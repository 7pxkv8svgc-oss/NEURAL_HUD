# Message Schema Reference

The 3D Neuronal Connectome HUD consumes three domain-agnostic JSON message types over any transport (demo simulator, SSE, WebSocket, or HTTP push):

1. `topology` — [`schema/topology.schema.json`](schema/topology.schema.json)
2. `state` — [`schema/state.schema.json`](schema/state.schema.json)
3. `event` — [`schema/event.schema.json`](schema/event.schema.json)

All semantic colors accept either a named palette key (`cyan`, `amber`, `crimson`, `emerald`, `violet`) or any CSS hex string (`#rrggbb` / `0xrrggbb`).

---

## 1. `topology`

Defines the nodes and axon bundles to render. You may provide explicit `pos: [x, y, z]` coordinates on any node, or omit `pos` to let `src/layout.js` compute a deterministic, clearance-aware 3D hemisphere layout grouped by `group` (with any `core: true` node placed at `[0, 0, 0]`). Both explicit and auto-computed positions scale uniformly with the viewer's live **SPREAD** multiplier (`engine.setSpread(val)`).

```json
{
  "type": "topology",
  "id": "microservices-v1",
  "label": "Production Microservices",
  "seed": 42,
  "nodes": [
    {
      "id": "gateway",
      "label": "API GATEWAY",
      "group": "core",
      "core": true,
      "radius": 1.02,
      "color": "cyan",
      "meta": { "region": "us-west-2", "tier": "edge" }
    },
    {
      "id": "auth",
      "label": "AUTH SVC",
      "group": "identity",
      "radius": 0.56,
      "meta": { "replicas": 3 }
    },
    {
      "id": "orders",
      "label": "ORDERS API",
      "group": "domain",
      "radius": 0.62,
      "pos": [4.1, 1.4, 0.8]
    }
  ],
  "edges": [
    { "id": "gw-auth", "from": "gateway", "to": "auth", "strands": 12, "label": "gRPC" },
    { "id": "gw-orders", "from": "gateway", "to": "orders", "strands": 10, "color": "amber" }
  ]
}
```

### Node Fields
| Field | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | Yes | Unique node ID. |
| `label` | `string` | No | Pin text (defaults to `id`). |
| `group` | `string` | No | Group/cluster key used by automatic layout. |
| `core` | `boolean` | No | Attaches the quad-axis gyro reactor rings (default `false`). |
| `radius` | `number` | No | Soma radius in world units (default `0.56`). |
| `pos` | `[x, y, z]` | No | Explicit 3D position. Omit for deterministic auto-layout. |
| `color` | `string` | No | Palette key or hex color. |
| `meta` | `object` | No | Arbitrary metadata displayed in the inspector drawer. |

### Edge Fields
| Field | Type | Required | Description |
|---|---|---|---|
| `id` | `string` | No | Optional edge ID (defaults to `${from}->${to}`). |
| `from` | `string` | Yes | Source node ID. |
| `to` | `string` | Yes | Target node ID. |
| `strands` | `integer` | No | Helical strands in bundle (1–24, default `12`). |
| `label` | `string` | No | Edge description. |
| `color` | `string` | No | Optional resting/default tint. |

---

## 2. `state`

Patches per-node telemetry and optional core reactor ring metrics. Unknown node IDs are safely ignored.

```json
{
  "type": "state",
  "ts": "2026-01-15T12:00:00Z",
  "core": {
    "ring1": 0.42,
    "ring2": 0.78,
    "rate": 18.5,
    "color": "violet"
  },
  "nodes": {
    "gateway": {
      "load": 0.64,
      "mem": 0.48,
      "temp": 58,
      "status": "ok",
      "badge": "64% · 58C"
    },
    "orders": {
      "load": 0.89,
      "mem": 0.87,
      "temp": 77,
      "status": "warn",
      "badge": "HIGH MEM"
    }
  }
}
```

### Status Colors
- `ok` — uses node's base/event color
- `warn` — amber tint + subtle thermal jitter
- `err` — crimson tint + strong jitter
- `offline` — dimmed idle state with `OFFLINE` pin suffix

---

## 3. `event`

Fires an animated action-potential pulse cascade along `path`. Each consecutive pair `[path[i], path[i+1]]` fires a staggered burst with traveling white-hot depolarization wavefronts, comet-tail particles, radial discharge sparks, and orthogonal 3-plane shockwave triads.

```json
{
  "type": "event",
  "id": "evt-001",
  "ts": "2026-01-15T12:00:01Z",
  "path": ["gateway", "auth", "orders"],
  "kind": "cyan",
  "intensity": 1.2,
  "latency_ms": 34,
  "burst_count": 28,
  "label": "POST /v1/orders (201)"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `path` | `string[]` | Yes | Ordered node IDs. 1 node triggers a local flare; 2+ triggers hop-by-hop bursts. |
| `kind` | `string` | No | Color key (`cyan`, `amber`, `crimson`, `emerald`, `violet`) or hex string. |
| `intensity` | `number` | No | Scales sparks & burst density (`0.1`–`3.0`, default `1.0`). |
| `latency_ms` | `number` | No | Controls pulse travel speed (default `42`). |
| `burst_count` | `integer` | No | Explicit comet-tail particles per hop. |
| `label` | `string` | No | Short summary shown in the event tape. |
| `meta` | `object` | No | Optional payload shown in the inspector. |

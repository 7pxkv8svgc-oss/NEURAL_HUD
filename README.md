# 3D Neuronal Connectome HUD

**Live Demo:** [https://7pxkv8svgc-oss.github.io/NEURAL_HUD/](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/) · [Homelab LAN](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/?preset=homelab) · [Microservices](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/?preset=microservices)

A standalone, open-source, domain-agnostic **3D Neuronal Connectome HUD** built with vendored Three.js (zero build step, zero external CDNs, zero WebGL post-processing bloom passes).

Feed it any graph of nodes, edges, telemetry states, and event paths to visualize live topologies: homelab LAN infrastructure, microservice meshes, data pipelines, CI/CD graphs, or agent swarms.

![3D Neuronal Connectome HUD showing the Homelab LAN demo](docs/screenshot.jpg)

## Highlights

- **Domain-agnostic JSON protocol** — Three clean message types (`topology`, `state`, `event`) documented with JSON Schema in [`schema/`](schema/) and [`SCHEMA.md`](SCHEMA.md).
- **Zero-build & zero-CDN** — Vendored Three.js `0.187.0` lives in `src/vendor/`. Deploy `src/` straight to GitHub Pages or serve it locally with any static HTTP server.
- **Clearance-aware adaptive layout + live Spread control** — Provide explicit `pos: [x, y, z]` coordinates or omit `pos` to let `src/layout.js` auto-arrange groups into well-spaced 3D hemispheres around an optional `core: true` node. Use the header **SPREAD** slider (`0.65x`–`2.40x`) or `?spread=` query parameter to expand dense graphs on the fly.
- **High-impact WebGL visual engine (`src/connectome.js`)**:
  - Lush, sinuous 3-generation dendritic arbors paired with sweeping 12-strand helically braided nerve fascicles and **organic axonal varicosities** (bioluminescent swellings nestled along the fibers that ignite in sequence as wavefronts pass)
  - Crisp point-cloud soma nuclei with ignition-only volumetric plasma coronas, luminous comet-tail orbs, sparks, and synaptic boutons (zero post-processing overhead)
  - High-voltage jagged synaptic lightning arcs crackling along tracts during high-intensity bursts, errors (`crimson`), `Replay`, and `Surge`
  - Bidirectional traffic lane separation so opposing `A → B` and `B → A` streams pass cleanly
  - **1-hop focus isolation** — Click any node pin or card to dim unrelated nodes/tracts and spotlight its immediate neighborhood (click the background or same node again to clear)
  - Bounded 2,000-particle flying swarm with 10-point white-hot comet tails, 600 discharge sparks, wireframe energy cages, 3-plane shockwave triads, and quad-axis counter-rotating reactor rings on whichever node sets `core: true`
  - 60 FPS cap + automatic pause on `document.hidden`
- **Multiple input modes**: Built-in client-side demos (`Homelab LAN`, `Microservices`), `Live SSE`, `Live WebSocket`, and an optional stdlib Python HTTP/SSE relay.

## Quickstart

### 1. Instant Static Demo (no backend)

Serve `src/` with any static server:

```bash
python -m http.server 8000 --directory src
```

Open `http://localhost:8000/`. Switch between **Demo: Homelab LAN** and **Demo: Microservices**, click any node pin or card to inspect metadata, click **Replay** on any event row, or hit **Surge**.

### 2. Live SSE with Optional Python Relay (stdlib only)

Start the relay server:

```bash
python examples/server.py --port 8080
```

In a second terminal, stream the sample CI/CD pipeline:

```bash
python examples/mock_sender.py --url http://127.0.0.1:8080
```

Open `http://127.0.0.1:8080/?sse=http://127.0.0.1:8080/events`.

### 3. Push Events Directly via `curl`

```bash
curl -X POST http://127.0.0.1:8080/event \
  -H "Content-Type: application/json" \
  -d '{"type":"event","path":["git","test","build"],"kind":"violet","latency_ms":35,"label":"Build triggered"}'
```

### 4. Query Parameters

- `?preset=homelab` — Start on Homelab LAN demo (default)
- `?preset=microservices` — Start on Microservices demo
- `?spread=1.35` — Set initial 3D node spacing multiplier (`0.65`–`2.4`)
- `?sse=http://host:port/events` — Connect directly to an SSE stream
- `?ws=ws://host:port/ws` — Connect directly to a WebSocket stream

## Schema Overview

See [`SCHEMA.md`](SCHEMA.md) for the complete specification and [`schema/`](schema/) for draft 2020-12 JSON Schemas.

```json
{ "type": "topology", "nodes": [{ "id": "a", "label": "NODE A", "core": true }, { "id": "b", "label": "NODE B", "group": "workers" }], "edges": [{ "from": "a", "to": "b", "strands": 12 }] }
{ "type": "state", "core": { "ring1": 0.4, "ring2": 0.7, "rate": 12 }, "nodes": { "b": { "load": 0.62, "mem": 0.48, "temp": 58, "status": "ok" } } }
{ "type": "event", "path": ["a", "b"], "kind": "cyan", "latency_ms": 28, "label": "job dispatched" }
```

## Library Usage

```js
import { mountConnectome } from './src/connectome.js';

const engine = mountConnectome(document.getElementById('canvas-wrap'), {
  autoOrbit: true,
  onNodeSelect: (id, node) => console.log('Selected:', id, node),
});

engine.applyMessage({ type: 'topology', nodes: [...], edges: [...] });
engine.setSpread(1.25); // Optional live spatial expansion (0.65 - 2.4)
engine.applyMessage({ type: 'state', nodes: { ... } });
engine.applyMessage({ type: 'event', path: ['a', 'b'], kind: 'emerald', latency_ms: 25 });
```

## Verification

Run the offline verification suite with Node.js:

```bash
node tests/verify.mjs
```

## Project Layout

```text
schema/                 JSON Schemas (topology, state, event)
src/
  index.html            Zero-build viewer shell
  styles.css            Flat 1px hairline 3-theme stylesheet
  connectome.js         Domain-agnostic Three.js 3D engine
  layout.js             Deterministic group-based 3D layout
  demo_presets.js       Built-in Homelab & Microservices demos
  transport.js          Demo, SSE, and WebSocket adapters
  app.js                Viewer & inspector rail controller
  vendor/               Vendored Three.js 0.187.0 + manifest
examples/
  server.py             Optional stdlib HTTP+SSE relay
  mock_sender.py        Optional stdlib event sender
tests/
  verify.mjs            Offline verification tests
```

## License

[MIT](LICENSE)

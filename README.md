# 3D Neuronal Connectome HUD

**Live Demo:** [https://7pxkv8svgc-oss.github.io/NEURAL_HUD/](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/) · [Dendritic (v3)](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/?mode=dendritic) · [Neural Overdrive](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/?mode=neural) · [Cosmic Web](https://7pxkv8svgc-oss.github.io/NEURAL_HUD/?mode=cosmic)

A standalone, open-source, domain-agnostic **3D Neuronal Connectome HUD** built with vendored Three.js (zero build step, zero external CDNs, zero WebGL post-processing bloom passes).

Feed it any graph of nodes, edges, telemetry states, and event paths to visualize live topologies: homelab LAN infrastructure, microservice meshes, data pipelines, CI/CD graphs, or agent swarms.

![3D Neuronal Connectome HUD showing the Homelab LAN demo](docs/screenshot.jpg)

## Highlights

- **Domain-agnostic JSON protocol** — Three clean message types (`topology`, `state`, `event`) documented with JSON Schema in [`schema/`](schema/) and [`SCHEMA.md`](SCHEMA.md).
- **Zero-build & zero-CDN** — Vendored Three.js `0.187.0` lives in `src/vendor/`. Deploy `src/` straight to GitHub Pages or serve it locally with any static HTTP server.
- **Deterministic layout** — Provide explicit `pos: [x, y, z]` coordinates or omit `pos` to let `src/layout.js` auto-arrange groups into balanced 3D hemispheres around an optional `core: true` node.
- **High-impact WebGL visual engine (`src/connectome.js`)**:
  - 3-generation fractal dendritic arbors with terminal synaptic bouton clouds & radial outward lightning waves
  - Multi-strand helically braided axon bundles with 4.5s plasma afterglow & traveling white-hot depolarization wavefronts
  - **3-Mode Visual Switcher Dropdown (`Dendritic Connectome (v3)`, `Neural Overdrive`, `Cosmic Web`)** — Switch cleanly between the minimalist midnight-slate (`#0f172a`) **Dendritic Connectome (v3)** look (hairline filaments, crisp square boutons, zero background clutter/cages), **Neural Overdrive** (pitch-black void, starfield, geodesic shell, shockwaves, TX/RX filament stream), and **Cosmic Web** (dark-matter filaments, carved cosmic voids, and golden supercluster halos)
  - Toggleable continuous **TX/RX filament particle stream** gliding along axon strands with distinct TX (`#00f0ff` cyan) and RX (`#ff4fd8` magenta) colors and a live **FLOW** brightness/intensity slider (`0%–100%`)
  - Bounded 2,000-particle flying swarm with 10-point white-hot comet tails
  - TX/RX node firing reactions: swell, spin boost, white-hot core ignition, spinning wireframe energy cage, orthogonal 3-plane 3D shockwave triads, radial discharge sparks, and projected `[TX]`/`[RX]` callout pins
  - Quad-axis counter-rotating reactor rings on whichever node sets `core: true` (omitted if none)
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
- `?mode=dendritic|neural|cosmic` — Start in `Dendritic Connectome`, `Neural Stream`, or `Cosmic Web` mode
- `?stream=0` — Start with the continuous TX/RX filament stream disabled
- `?flow=0.75` — Set initial TX/RX filament stream brightness/intensity (`0`–`1`)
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

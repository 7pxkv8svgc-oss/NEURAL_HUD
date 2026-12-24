/**
 * Connectome HUD viewer controller.
 * Zero-build ES module connecting the Three.js engine, inspector rail,
 * and pluggable transports (demo presets, SSE, WebSocket).
 */

import { mountConnectome } from './connectome.js?v=8';
import { createDemoAdapter, createSSEAdapter, createWebSocketAdapter } from './transport.js';

const MAX_TAPE_ROWS = 40;

const canvasWrap = document.getElementById('canvas-wrap');
const stageCol = document.getElementById('stage-col');
const desk = document.getElementById('desk');
const connStatus = document.getElementById('conn-status');
const sourceSelect = document.getElementById('source-select');
const endpointBar = document.getElementById('endpoint-bar');
const endpointInput = document.getElementById('endpoint-input');
const btnConnect = document.getElementById('btn-connect');
const modeSelect = document.getElementById('mode-select');
const btnStream = document.getElementById('btn-stream');
const flowControl = document.querySelector('.flow-control');
const streamSlider = document.getElementById('stream-slider');
const streamValue = document.getElementById('stream-value');
const btnSurge = document.getElementById('btn-surge');
const btnOrbit = document.getElementById('btn-orbit');
const btnReset = document.getElementById('btn-reset');
const btnRail = document.getElementById('btn-rail');
const topoLabel = document.getElementById('topo-label');
const nodeDetail = document.getElementById('node-detail');
const nodeCount = document.getElementById('node-count');
const nodesGrid = document.getElementById('nodes-grid');
const eventCount = document.getElementById('event-count');
const tapeBody = document.getElementById('tape-body');

let activeAdapter = null;
let selectedId = null;
let eventHistory = [];
let totalEvents = 0;

const engine = mountConnectome(canvasWrap, {
  autoOrbit: true,
  onNodeSelect(id, node) {
    selectedId = id;
    renderNodeDetail(node);
    highlightNodeCards();
  },
});

function setStatus({ state, label }) {
  connStatus.textContent = label || state.toUpperCase();
  connStatus.className = 'status-tag';
  if (state === 'live') connStatus.classList.add('live');
  else if (state === 'warn') connStatus.classList.add('warn');
  else if (state === 'err') connStatus.classList.add('err');
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderNodeDetail(node) {
  if (!node) {
    nodeDetail.className = 'empty-hint';
    nodeDetail.textContent = 'Click any node pin or card to inspect metadata and telemetry.';
    return;
  }
  const st = node.state || {};
  const metaEntries = Object.entries(node.meta || {});
  const rows = [
    ['ID', node.id],
    ['GROUP', node.group],
    ['STATUS', String(st.status || 'ok').toUpperCase()],
    ['LOAD', `${Math.round((st.load || 0) * 100)}%`],
    ['MEM', `${Math.round((st.mem || 0) * 100)}%`],
  ];
  if (st.temp != null) rows.push(['TEMP', `${Math.round(st.temp)}C`]);
  for (const [k, v] of metaEntries) {
    rows.push([k.toUpperCase(), typeof v === 'object' ? JSON.stringify(v) : String(v)]);
  }
  nodeDetail.className = 'detail-kv';
  nodeDetail.innerHTML = rows
    .map(([k, v]) => `<span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong>`)
    .join('');
}

function renderNodesGrid() {
  const nodes = engine.getNodes();
  nodeCount.textContent = String(nodes.length);
  nodesGrid.innerHTML = nodes
    .map((n) => {
      const st = n.state || {};
      const loadPct = Math.round((st.load || 0) * 100);
      const memPct = Math.round((st.mem || 0) * 100);
      const status = st.status || 'ok';
      const boxCls = ['node-box'];
      if (n.id === selectedId) boxCls.push('selected');
      if (status === 'warn') boxCls.push('warn');
      if (status === 'err') boxCls.push('err');
      const fillCls = status === 'err' ? 'err' : (status === 'warn' ? 'warn' : '');
      const badgeCls = status === 'err' ? 'b-err' : (status === 'warn' ? 'b-warn' : 'b-ok');
      return `
        <div class="${boxCls.join(' ')}" data-node-card="${escapeHtml(n.id)}">
          <div class="node-hdr">
            <strong>${escapeHtml(n.label)}</strong>
            <span class="badge ${badgeCls}">${escapeHtml(status)}</span>
          </div>
          <div class="bar"><div class="${fillCls}" style="width:${loadPct}%"></div></div>
          <div class="node-sub">
            <span>L:${loadPct}% M:${memPct}%</span>
            <span>${st.temp != null ? `${Math.round(st.temp)}C` : escapeHtml(n.group)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  nodesGrid.querySelectorAll('[data-node-card]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.selectNode(el.getAttribute('data-node-card'));
    });
  });

  if (selectedId) {
    const found = nodes.find((n) => n.id === selectedId) || null;
    renderNodeDetail(found);
  }
}

function highlightNodeCards() {
  nodesGrid.querySelectorAll('[data-node-card]').forEach((el) => {
    el.classList.toggle('selected', el.getAttribute('data-node-card') === selectedId);
  });
}

function formatTime(ts) {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return '--:--:--';
  return d.toTimeString().slice(0, 8);
}

function appendTapeEvent(ev) {
  totalEvents += 1;
  eventCount.textContent = String(totalEvents);
  eventHistory.unshift(ev);
  if (eventHistory.length > MAX_TAPE_ROWS) eventHistory.pop();

  tapeBody.innerHTML = eventHistory
    .map((item, idx) => {
      const pathText = Array.isArray(item.path) ? item.path.join(' → ') : '';
      const label = item.label ? `<div>${escapeHtml(item.label)}</div>` : '';
      const lat = item.latency_ms != null ? Math.round(item.latency_ms) : '—';
      const kindCls = item.kind === 'crimson' ? 'b-err' : (item.kind === 'amber' ? 'b-warn' : 'b-info');
      return `
        <tr data-event-idx="${idx}">
          <td>${escapeHtml(formatTime(item.ts))}</td>
          <td>${label}<span class="badge ${kindCls}">${escapeHtml(pathText)}</span></td>
          <td>${escapeHtml(lat)}</td>
          <td><button class="btn-mini" type="button" data-replay-idx="${idx}">Replay</button></td>
        </tr>
      `;
    })
    .join('');

  tapeBody.querySelectorAll('[data-event-idx]').forEach((row) => {
    const evObj = eventHistory[Number(row.getAttribute('data-event-idx'))];
    row.addEventListener('mouseenter', () => {
      if (evObj) engine.highlightEvent(evObj);
    });
    row.addEventListener('mouseleave', () => {
      engine.clearHighlight();
    });
  });

  tapeBody.querySelectorAll('[data-replay-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const evObj = eventHistory[Number(btn.getAttribute('data-replay-idx'))];
      if (evObj) engine.replayEvent(evObj);
    });
  });
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  engine.applyMessage(msg);
  if (msg.type === 'topology') {
    topoLabel.textContent = msg.label || msg.id || '';
    eventHistory = [];
    totalEvents = 0;
    eventCount.textContent = '0';
    tapeBody.innerHTML = '';
    renderNodesGrid();
  } else if (msg.type === 'state') {
    renderNodesGrid();
  } else if (msg.type === 'event') {
    appendTapeEvent(msg);
  }
}

function stopAdapter() {
  if (activeAdapter) {
    activeAdapter.stop();
    activeAdapter = null;
  }
}

function startSource(value, customUrl = '') {
  stopAdapter();
  if (value === 'sse') {
    endpointBar.classList.add('visible');
    endpointInput.placeholder = 'http://localhost:8080/events';
    if (customUrl) endpointInput.value = customUrl;
    const url = endpointInput.value.trim();
    if (url) {
      activeAdapter = createSSEAdapter(url, handleMessage, setStatus);
      activeAdapter.start();
    } else {
      setStatus({ state: 'warn', label: 'ENTER SSE URL' });
    }
    return;
  }

  if (value === 'ws') {
    endpointBar.classList.add('visible');
    endpointInput.placeholder = 'ws://localhost:8080/ws';
    if (customUrl) endpointInput.value = customUrl;
    const url = endpointInput.value.trim();
    if (url) {
      activeAdapter = createWebSocketAdapter(url, handleMessage, setStatus);
      activeAdapter.start();
    } else {
      setStatus({ state: 'warn', label: 'ENTER WS URL' });
    }
    return;
  }

  endpointBar.classList.remove('visible');
  const presetKey = value.startsWith('demo:') ? value.slice(5) : 'homelab';
  activeAdapter = createDemoAdapter(presetKey, handleMessage, setStatus);
  activeAdapter.start();
}

// Control bindings
sourceSelect.addEventListener('change', () => {
  startSource(sourceSelect.value);
});

btnConnect.addEventListener('click', () => {
  startSource(sourceSelect.value);
});

endpointInput.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter') startSource(sourceSelect.value);
});

function syncStreamUi(on) {
  btnStream.classList.toggle('active', on);
  if (flowControl) flowControl.classList.toggle('disabled', !on);
}

function applyVisualMode(mode, { syncDefaultStream = true } = {}) {
  const normalized = mode === 'dendritic' || mode === 'neural' || mode === 'cosmic' ? mode : 'cosmic';
  engine.setVisualMode(normalized);
  modeSelect.value = normalized;
  if (stageCol) stageCol.classList.toggle('mode-dendritic', normalized === 'dendritic');
  if (syncDefaultStream) {
    const wantStream = normalized !== 'dendritic';
    const on = engine.setStreamEnabled(wantStream);
    syncStreamUi(on);
  }
}

modeSelect.addEventListener('change', () => {
  applyVisualMode(modeSelect.value, { syncDefaultStream: true });
});

btnStream.addEventListener('click', () => {
  const on = engine.toggleStream();
  syncStreamUi(on);
});

streamSlider.addEventListener('input', () => {
  const actual = engine.setStreamIntensity(Number(streamSlider.value));
  streamValue.textContent = `${Math.round(actual * 100)}%`;
});

btnSurge.addEventListener('click', () => engine.triggerSurge());

btnOrbit.addEventListener('click', () => {
  const on = engine.toggleOrbit();
  btnOrbit.classList.toggle('active', on);
});

btnReset.addEventListener('click', () => engine.resetView());

btnRail.addEventListener('click', () => {
  const collapsed = desk.classList.toggle('rail-collapsed');
  btnRail.classList.toggle('active', !collapsed);
  window.dispatchEvent(new Event('resize'));
});

document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const theme = btn.getAttribute('data-theme-btn');
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-btn]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
  });
});

// Boot from query parameters (?sse=..., ?ws=..., ?preset=..., ?mode=dendritic|neural|cosmic, ?stream=0|1, ?flow=0..1)
const params = new URLSearchParams(window.location.search);
const requestedMode = params.get('mode');
const explicitStream = params.get('stream');
if (requestedMode === 'dendritic' || requestedMode === 'neural' || requestedMode === 'cosmic') {
  applyVisualMode(requestedMode, { syncDefaultStream: explicitStream === null });
} else if (params.get('cosmic') === '0' || params.get('cosmic') === 'false') {
  applyVisualMode('dendritic', { syncDefaultStream: explicitStream === null });
} else {
  applyVisualMode('cosmic', { syncDefaultStream: explicitStream === null });
}
if (explicitStream === '0' || explicitStream === 'false') {
  engine.setStreamEnabled(false);
  syncStreamUi(false);
} else if (explicitStream === '1' || explicitStream === 'true') {
  engine.setStreamEnabled(true);
  syncStreamUi(true);
}
if (params.get('flow')) {
  const f = Number(params.get('flow'));
  if (Number.isFinite(f)) {
    const actual = engine.setStreamIntensity(f);
    streamSlider.value = String(actual);
    streamValue.textContent = `${Math.round(actual * 100)}%`;
  }
}
if (params.get('sse')) {
  sourceSelect.value = 'sse';
  startSource('sse', params.get('sse'));
} else if (params.get('ws')) {
  sourceSelect.value = 'ws';
  startSource('ws', params.get('ws'));
} else if (params.get('preset') === 'microservices') {
  sourceSelect.value = 'demo:microservices';
  startSource('demo:microservices');
} else {
  sourceSelect.value = 'demo:homelab';
  startSource('demo:homelab');
}

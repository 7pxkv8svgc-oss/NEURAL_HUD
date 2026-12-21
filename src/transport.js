/**
 * Clean transport adapters for the 3D Neuronal Connectome HUD.
 * All adapters implement { start(), stop() } and emit parsed JSON messages
 * conforming to schema/{topology,state,event}.schema.json.
 */

import { createDemoSimulator } from './demo_presets.js';

export function createDemoAdapter(presetKey, onMessage, onStatus = () => {}) {
  const sim = createDemoSimulator(presetKey, onMessage);
  return {
    start() {
      onStatus({ state: 'live', label: `DEMO (${presetKey.toUpperCase()})` });
      sim.start();
    },
    stop() {
      sim.stop();
    },
  };
}

export function createSSEAdapter(url, onMessage, onStatus = () => {}) {
  let es = null;
  return {
    start() {
      if (!url) {
        onStatus({ state: 'err', label: 'MISSING SSE URL' });
        return;
      }
      onStatus({ state: 'warn', label: 'CONNECTING SSE' });
      es = new EventSource(url);
      es.onopen = () => onStatus({ state: 'live', label: `SSE · ${url}` });
      es.onerror = () => onStatus({ state: 'err', label: 'SSE ERROR / RETRY' });
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          onMessage(msg);
        } catch {
          // Ignore malformed keep-alive payloads
        }
      };
    },
    stop() {
      if (es) {
        es.close();
        es = null;
      }
    },
  };
}

export function createWebSocketAdapter(url, onMessage, onStatus = () => {}) {
  let ws = null;
  let closedByUser = false;
  let retryTimer = null;

  function connect() {
    if (closedByUser) return;
    if (!url) {
      onStatus({ state: 'err', label: 'MISSING WS URL' });
      return;
    }
    onStatus({ state: 'warn', label: 'CONNECTING WS' });
    try {
      ws = new WebSocket(url);
    } catch {
      onStatus({ state: 'err', label: 'INVALID WS URL' });
      return;
    }
    ws.onopen = () => onStatus({ state: 'live', label: `WS · ${url}` });
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        onMessage(msg);
      } catch {
        // Ignore non-JSON frames
      }
    };
    ws.onerror = () => onStatus({ state: 'err', label: 'WS ERROR' });
    ws.onclose = () => {
      if (!closedByUser) {
        onStatus({ state: 'warn', label: 'WS RECONNECTING' });
        retryTimer = window.setTimeout(connect, 2000);
      }
    };
  }

  return {
    start() {
      closedByUser = false;
      connect();
    },
    stop() {
      closedByUser = true;
      if (retryTimer != null) window.clearTimeout(retryTimer);
      if (ws) {
        ws.close();
        ws = null;
      }
    },
  };
}

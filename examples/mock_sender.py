#!/usr/bin/env python3
"""Optional stdlib-only mock sender for examples/server.py.

Pushes a sample CI/CD pipeline topology, periodic state updates,
and event cascades to http://127.0.0.1:8080/event.

Usage:
    python examples/mock_sender.py --url http://127.0.0.1:8080
"""

from __future__ import annotations

import argparse
import json
import random
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

TOPOLOGY = {
    "type": "topology",
    "id": "cicd-pipeline",
    "label": "CI/CD Pipeline",
    "seed": 9001,
    "nodes": [
        {"id": "git",      "label": "GIT HUB",     "group": "source", "core": True, "radius": 1.0, "color": "cyan"},
        {"id": "lint",     "label": "LINT/FMT",    "group": "check",  "radius": 0.5, "color": "emerald"},
        {"id": "test",     "label": "UNIT TESTS",  "group": "check",  "radius": 0.58, "color": "cyan"},
        {"id": "build",    "label": "BUILD IMG",   "group": "build",  "radius": 0.62, "color": "violet"},
        {"id": "registry", "label": "REGISTRY",    "group": "build",  "radius": 0.54, "color": "amber"},
        {"id": "staging",  "label": "STAGING",     "group": "deploy", "radius": 0.56, "color": "cyan"},
        {"id": "prod",     "label": "PRODUCTION",  "group": "deploy", "radius": 0.64, "color": "emerald"},
    ],
    "edges": [
        {"from": "git",      "to": "lint",     "strands": 8,  "label": "PR check"},
        {"from": "git",      "to": "test",     "strands": 12, "label": "Matrix"},
        {"from": "lint",     "to": "build",    "strands": 8,  "label": "Pass"},
        {"from": "test",     "to": "build",    "strands": 12, "label": "Pass"},
        {"from": "build",    "to": "registry", "strands": 10, "label": "Push"},
        {"from": "registry", "to": "staging",  "strands": 10, "label": "Rollout"},
        {"from": "staging",  "to": "prod",     "strands": 12, "label": "Promote"},
    ],
}

EVENTS = [
    {"path": ["git", "lint", "build"],                 "kind": "emerald", "latency_ms": 22, "label": "Lint passed"},
    {"path": ["git", "test", "build", "registry"],     "kind": "violet",  "latency_ms": 48, "label": "Container built & pushed"},
    {"path": ["registry", "staging"],                  "kind": "cyan",    "latency_ms": 34, "label": "Deploy staging ok"},
    {"path": ["staging", "prod"],                      "kind": "emerald", "latency_ms": 38, "label": "Canary promoted 100%"},
    {"path": ["git", "test"],                          "kind": "crimson", "latency_ms": 74, "label": "Flaky test retry"},
]


def post_json(base_url: str, endpoint: str, payload: dict) -> None:
    url = base_url.rstrip("/") + endpoint
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        resp.read()


def main() -> None:
    parser = argparse.ArgumentParser(description="Send mock topology/state/events to Connectome server")
    parser.add_argument("--url", default="http://127.0.0.1:8080")
    parser.add_argument("--interval", type=float, default=1.2)
    args = parser.parse_args()

    print(f"Sending topology to {args.url}/topology ...")
    post_json(args.url, "/topology", TOPOLOGY)

    seq = 0
    while True:
        try:
            now = datetime.now(timezone.utc).isoformat()
            if seq % 2 == 0:
                nodes = {}
                for n in TOPOLOGY["nodes"]:
                    load = round(random.uniform(0.15, 0.85), 2)
                    mem = round(random.uniform(0.25, 0.88), 2)
                    nodes[n["id"]] = {
                        "load": load,
                        "mem": mem,
                        "temp": round(40 + load * 35),
                        "status": "warn" if mem > 0.84 else "ok",
                        "badge": f"{int(load * 100)}%",
                    }
                post_json(args.url, "/state", {
                    "type": "state",
                    "ts": now,
                    "core": {
                        "ring1": round(random.uniform(0.2, 0.9), 2),
                        "ring2": round(random.uniform(0.3, 0.9), 2),
                        "rate": round(random.uniform(6.0, 22.0), 1),
                        "color": "violet",
                    },
                    "nodes": nodes,
                })

            ev = dict(random.choice(EVENTS))
            seq += 1
            ev["type"] = "event"
            ev["id"] = f"mock-{seq}"
            ev["ts"] = now
            post_json(args.url, "/event", ev)
            print(f"Sent event #{seq}: {ev['label']}")
            time.sleep(args.interval)
        except urllib.error.URLError as exc:
            print(f"Connection error: {exc}. Retrying in 2s...")
            time.sleep(2.0)
        except KeyboardInterrupt:
            print("\nStopped.")
            break


if __name__ == "__main__":
    main()

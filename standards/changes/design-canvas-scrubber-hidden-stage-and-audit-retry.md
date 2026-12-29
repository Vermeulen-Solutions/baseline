---
bump: patch
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Guard Motion Scrubber metrics across hidden stages and retry transient loopback navigations in audit:ui

Prevented hidden preview iframes (`0x0` layout viewport while `Site` view, Taste Compass, 3-up Remix, or Rounds curtain stages are active) from emitting or overwriting `scrubberMaxScrollY` in Studio Shell, cancelled stale `setMode` settle timers across view switches, and added a single transient-connection navigation retry in `audit:ui` to avoid spurious `load-failed` misses under concurrent browser startup.

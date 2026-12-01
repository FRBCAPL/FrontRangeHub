# Phase 4F.4 — Operator testing handoff

**Status:** Engineering validation ready for operator acceptance. **4F.4 not accepted. 4F.5 not authorized.**  
**Legacy remains the production default.**  
**Preserve the four previously completed operator games (8 / 9 / 10 / One Pocket).**

Do not mark untested items as passed.

---

## 1. Benchmark clarification (read before measuring)

| Class | Route | Engines | Rendering workload | Definitive legacy vs session? |
| --- | --- | --- | --- | --- |
| **Isolated session harness** | `#/play-pool/benchmark-harness` | **Session only** | Empty `onRender` — no shipping canvas / React flight path | **No** |
| **Full Play Pool integration** | `#/play-pool` | **Legacy and session** | Shipping `SimplePoolGame` | **Yes — required** |

The isolated harness (`runSessionScenarios.js`) is useful and reusable. It is **not** equivalent to measuring both engines under the real Play Pool UI. A fresh matched **legacy** Phase A baseline on `#/play-pool` is **required** for a definitive comparative conclusion (not optional).

Prior single post-fix session sample and the IDE harness smoke must **not** be treated as acceptance-level proof.

---

## 2. Harness access restrictions

| Control | Behavior |
| --- | --- |
| Routes | `#/play-pool/benchmark-harness`, `decision-harness`, `lifecycle-harness`, `bridge-harness` |
| Access | **Vite `import.meta.env.DEV` OR authenticated hub admin** (`PlayPoolHarnessGate`) |
| Ordinary users | Redirected to `#/play-pool` on production builds when not admin |
| `attachTestHarness` | Not re-exported from `session/index.js`; only imported by tests / harness fixtures |
| Benchmark authority | Isolated sessions only — not wired into shipping gameplay |

---

## 3. Isolated session harness (optional regression)

### Commands

```bat
cd FrontEnd
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open **standalone Chrome** (foreground tab):

`http://127.0.0.1:4173/#/play-pool/benchmark-harness`

(Sign in as admin on production preview, or use `npm run dev` which allows DEV access.)

### Controls

1. Set **Repeats** to **5**
2. Click **Run isolated session suite**
3. Keep the tab focused until progress shows `done` (~3–8 minutes typical)
4. Click **Download JSON** → archive as `phase4f4-benchmark-isolated-session-<date>.json`

### Invalid run — discard if any of:

- p95 frame time ≳ **100 ms**
- Break duration ≳ **20 s**
- Many frames ~**1000 ms** (background throttle)
- Tab was backgrounded / laptop slept / IDE browser used

---

## 4. Matched legacy / session full-UI procedure (**required**)

Same machine, same Chrome profile window size, production preview, foreground tab.

### A — Fresh legacy Phase A baseline

1. `http://127.0.0.1:4173/#/play-pool/admin` → **Modes** → experimental **off**
2. Open `http://127.0.0.1:4173/#/play-pool` → **new match** (confirm `data-engine=legacy` in DOM)
3. DevTools Console → paste snippet from **Copy full-UI capture snippet** on the benchmark page (or `integrationPhaseACapture.js`)
4. For each scenario (idle ~4s optional; then break / soft-cut / mid / spin), run:

```js
await __playPoolCapturePhaseA('fullRackBreak')  // then Lock aim → Shoot → Strike
__playPoolDownloadLastPhaseA()
```

5. Repeat **5** comparable strikes per scenario. Archive files. **Do not overwrite** `fixtures/phase4f1-browser-baseline.json`.

### B — Matched session Phase A

1. Admin → experimental **on** → return to Play Pool → **new match** (`data-engine=session`)
2. Same snippet, same strike intents, **5** runs per scenario
3. Archive as `phase4f4-integration-session-*.json`

### Boundaries

Use `fixtures/phase4f4-perf-boundaries.md` **Phase A only** (strike → physical rest). Exclude splash/tip time from physics comparison.

---

## 5. Production decision overlays & coaching (controlled)

Harness `#/play-pool/decision-harness` proves option ids / resolution — **not** the shipping overlay chrome.

On live `#/play-pool` with experimental **on** (and again with legacy if comparing):

| Decision | Controlled setup |
| --- | --- |
| Choose pocket | Discipline **One Pocket** → start match → foot-pocket card |
| Push-out | **9-ball**, legal break that leaves push-out available → take push-out stroke → Accept / Give shot back |
| Illegal break re-rack | **8-ball**, break that fails rail requirement → Incoming breaks / Original breaks |
| Illegal pocket accept | **10-ball** call-shot, pocket a non-called ball → Accept table / Require re-shot |

Also verify: foul tip text, splash ordering, AI waits until coaching finishes, multi-step clinch splash still host-owned.

---

## 6. Concise live gameplay acceptance checklist

**Preserve prior four discipline games.** Check only what you exercise.

### Performance

- [ ] Foreground Chrome isolated harness (optional) — valid run exported  
- [ ] Matched legacy Phase A ×5 (full UI) exported  
- [ ] Matched session Phase A ×5 (full UI) exported  
- [ ] Soft-cut included in matched sets  

### Feel

- [ ] Full-power break vs legacy  
- [ ] Soft cut / draw / follow / side spin  
- [ ] Aim assist + timing meter vs legacy  
- [ ] Legal + illegal BIH  
- [ ] Touchscreen  

### Match

- [ ] Multi-game race vs computer  
- [ ] Human vs human  
- [ ] Best-of progression  
- [ ] Play-again Yes  
- [ ] Play-again No  
- [ ] Rematch scoreboard reset  

### Coaching / decisions

- [ ] Computer waits for coaching  
- [ ] Live decision overlays + options  
- [ ] Foul explanations + splash order  

### Safety

- [ ] Leave / re-enter Play Pool  
- [ ] Experimental off → new legacy match  

### Defects

- [ ] Notes / copy acceptance results  

**0/17 until you mark them.** Engineering harness passes ≠ operator passes.

---

## 7. Stop conditions

- Phase 4F.4 remains **in progress** until you sign the checklist in writing.  
- No Phase 4F.5, no legacy authority removal, no default-on, no Phase 5.

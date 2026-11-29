# Play Pool — Manual Smoke Tests

Run after any Phase 2+ change that touches engine or rules. ~10–15 minutes total.

## Prep

1. `cd FrontEnd && npm run dev`
2. Open `#/play-pool`
3. Use lesson tips on for first pass if helpful; mute if noisy

## All disciplines

- [ ] Menu loads; each mode card opens setup
- [ ] Coin flip / breaker works
- [ ] Aim, Lock Aim, power, spin, timing meter, Shoot
- [ ] Phone landscape: Lock/Shoot usable; aim still works

## 10-Ball

- [ ] Legal break with pocket → continue + push-out offer
- [ ] Dry legal break → other player + push-out
- [ ] Break foul → BIH + push-out still offered
- [ ] Wrong ball first → foul BIH
- [ ] Scratch → BIH
- [ ] Illegal call → accept / make re-shoot
- [ ] Legal called 10 → win
- [ ] Two fouls → warning; third (after warn) → loss

## 9-Ball

- [ ] No call-shot UI required
- [ ] 9 on legal break → win
- [ ] Illegal 9 → spotted
- [ ] Push-out accept / give back

## 8-Ball

- [ ] Open table after break; group assignment on first legal group pocket
- [ ] Wrong group first → foul BIH
- [ ] Foul while on 8 with 8 up → BIH, game continues
- [ ] Early 8 → loss
- [ ] Called 8 wrong pocket → loss
- [ ] Legal 8 → win
- [ ] No push-out controls

## One Pocket

- [ ] Choose foot pocket
- [ ] Score in own pocket → continue
- [ ] Ball in other foot → opponent scores
- [ ] Scratch → kitchen BIH + ball penalty
- [ ] Race to 8 ends rack

## AI

- [ ] vs Computer completes at least one full rack without soft-lock
- [ ] Tips do not permanently block computer (dismiss / timeout)

## Admin / visits (if credentials)

- [ ] `#/play-pool/admin` loads for admin
- [ ] Visit row appears for menu / session (non-blocking if offline)

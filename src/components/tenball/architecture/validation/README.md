# Phase 2B validation (isolated)

## Worktree baseline

```bash
cd FrontEnd
git worktree add ../FrontEnd-phase1-physics play-pool-arch-phase1-accepted
node src/components/tenball/architecture/validation/build-phase1-baseline.mjs
```

Remove when done:

```bash
git worktree remove ../FrontEnd-phase1-physics
```

`phase1EmbeddedPhysics.generated.js` is committed so CI/tests do not require the worktree every run. Rebuild if the Phase 1 tag definition of embedded physics must be refreshed (should be rare).

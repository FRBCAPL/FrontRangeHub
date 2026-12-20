# Play Pool — Correctness and Multiplayer Hardening

Deployment has not been performed. Production deployment requires approval after the independent review.

## Guest authentication

Guests authenticate with credentials issued by `POST /auth/guest` on the multiplayer server.

- Credential format: `guest:v1.<publicId>.<expiresAtMs>.<signature>`
- The signature is HMAC-SHA256 using `PLAY_POOL_MP_GUEST_SECRET`.
- Credentials last 30 days. Presenting a valid credential to `POST /auth/guest` renews it and keeps the same public id, which preserves reconnection to a seat.
- The public id (`guest_...`) can appear on a seat. It cannot authenticate by itself.
- Signed-in players continue to use `sb:<jwt>`. A combined token can include the guest credential as a fallback.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `PLAY_POOL_MP_GUEST_SECRET` | Signing secret for guest credentials. Required in production and must contain at least 32 characters. `render-play-pool-mp.yaml` requests a generated value. |
| `PLAY_POOL_MP_ALLOW_DEV_AUTH` | Set to `0` in the Render blueprint. Production rejects unsigned `dev:<id>` tokens regardless of this value. Outside production, legacy tokens remain accepted unless this is `0`. |
| `NODE_ENV` | `production` enables fail-closed guest authentication. |
| `PLAY_POOL_MP_WAITING_ROOM_TTL_MS` | Optional. Inactive private waiting or coin-flip rooms expire after this many milliseconds. Default: 10 minutes. |
| `PLAY_POOL_MP_ABANDONED_MATCH_TTL_MS` | Optional. Additional time after reconnect grace before an abandoned live private match is removed. Default: 5 minutes. |
| `PLAY_POOL_MP_FINISHED_ROOM_TTL_MS` | Optional. Rematch window for finished private rooms. Default: 30 minutes. |
| `PLAY_POOL_MP_ROOM_SWEEP_MS` | Optional. Cleanup interval. Default: 30 seconds. |
| `PLAY_POOL_MP_RECONNECT_GRACE_MS` | Existing reconnect grace. Default: 2 minutes. Expiration respects it. |

If production has no valid guest secret, guest credential issuance returns HTTP 503 and guest credentials are rejected. Unsigned legacy guest tokens are rejected in production.

Changing `PLAY_POOL_MP_GUEST_SECRET` invalidates stored guest credentials. Those guests receive new public ids and cannot rejoin seats held by their previous ids.

## Deployment coordination

1. Configure `PLAY_POOL_MP_GUEST_SECRET` on the production multiplayer service before or together with deploying the server.
2. Deploy the multiplayer server and the frontend together. The updated frontend requests server-issued guest credentials. The updated production server rejects the old `dev:<id>` guest tokens.
3. Existing browsers that stored a legacy guest id receive a new server-issued identity. A guest who was seated under the old id cannot reclaim that seat after the change.
4. Regression gates run before deployment:
   - `.github/workflows/deploy.yml` and `.github/workflows/render-webhook.yml` run `npm run test:play-pool` and the multiplayer `npm test` before building and deploying the frontend.
   - The Render multiplayer build runs the multiplayer tests and the frontend Play Pool tests.

## Regression commands

```
cd FrontEnd
npm run test:play-pool

cd FrontEnd/services/play-pool-mp
npm test
```

The frontend runner discovers every `*.test.js` under `src/components/tenball`. The multiplayer test command runs every test file in `services/play-pool-mp/test`.

`hardening.guestIdentityClient.test.js` bundles the identity module in memory with the esbuild JavaScript API and `write: false`, then loads the generated module from a data URL. It does not launch the esbuild executable or create a temporary bundle directory.

`esbuild` 0.18.20 is declared directly in the frontend development dependencies. The Render build and the parent workflows install dependencies with `npm ci --include=dev`, so development dependencies remain available when `NODE_ENV=production`.

Ordinary regression runs do not write fixture or performance files. Optional reports are written to the operating system temporary directory only when `PLAY_POOL_WRITE_TEST_REPORTS=1`. The baseline performance script runs only when `PLAY_POOL_RUN_PERF=1`.

## Second pass

### Physics parity

The full-rack parity fixture places neighbouring balls 14.25 units apart while the ball diameter is 15, so the balls overlap by 0.75 units. Revision `ad4932d2e` intentionally stopped treating resting or separating overlaps as collision impulses. That revision changed the overlapping full-rack result from 280 frames to 292 frames and changed the final positions. A rack with non-overlapping spacing still matches the preserved Phase 1 engine.

Exact extraction parity is retained for the other scenarios and for a full rack with valid spacing. The overlapping scenario checks that the simulation finishes and that first contact is the apex ball. `hardening.physicsInvariants.test.js` checks stationary and separating overlaps, approaching overlaps, false cue contact, first contact, repeatability, finite values, termination, and a valid rack. The production physics engine was not changed.

### Physics and settlement recovery

An exception thrown during an active simulation moves the session into `simulation_fault`. The server then restores the pre-shot table and rules through the host recovery command. A settlement fault uses the host settlement rollback, which is available only while the failed settlement has not been committed and the pre-shot state is retained.

If rollback cannot be completed, the server ends that match, marks the room finished, and records no winner. Both clients receive `physicsError`, `physicsOk`, `recovered`, `recoveryError`, `failureKind`, `terminated`, `lifecycle`, and `stateVersion`.

Players cannot send recovery commands. Recovery commands are rejected outside the matching fault lifecycle or when the pre-shot state is unavailable.

### WebSocket authentication

The browser sends its credential in the `Authorization` header of `POST /auth/ws-ticket`. The server returns a random ticket that expires after 30 seconds and can be used once. The WebSocket URL contains `?ticket=`.

A connection that sends `?token=` receives `client-refresh-required`. HTTP requests no longer accept credentials from the query string.

Older frontends cannot connect to the updated server until the browser loads the updated frontend. An updated frontend connected to an older server receives `match-server-update-required` because that server has no ticket endpoint.

### Guest credential lifecycle

The browser reuses a stored guest credential until it is within 24 hours of expiration. An expired credential cannot renew the previous identity. If issuance returns a different public guest id, the browser clears the remembered active room and shows that the previous guest session expired.

Signed-in players send `sb:<jwt>` without requesting a guest credential.

Production startup exits if `PLAY_POOL_MP_GUEST_SECRET` is missing or shorter than 32 characters. `/health` returns HTTP 503 when production authentication or the session module is unavailable.

Creating a public challenge table in production requires a verified signed-in account. `PLAY_POOL_MP_PUBLIC_ALLOW_DEV=1` has no effect when `NODE_ENV=production`.

Authentication establishes who a player is; authorization determines what that player can do. Guests authenticated with valid server-issued signed credentials may view public tables, spectate, join the waiting list, accept call-ups, play matches, and rejoin the line after losing. A guest who wins remains at the table as the defending player under the winner-stays rules. The original table creator and the current defending player are distinct roles.

Queue participation requires an authenticated WebSocket connection. Connections without a valid single-use ticket are rejected. Public-table chat keeps its existing permission: sending a message at a public table requires a verified signed-in account. Account statistics and progression eligibility are unchanged; guest matches are not recorded in account statistics.

Guest issuance is limited to 30 requests per minute per client address. Expired rate-limit entries are removed instead of clearing every entry. Set `PLAY_POOL_MP_TRUST_PROXY` to the number of trusted proxy hops when the service is behind a reverse proxy. The Render blueprint sets it to `1`. If it is unset, Express uses the direct socket address, and clients behind one proxy can share a limit.

Keep `PLAY_POOL_MP_GUEST_SECRET` unchanged across redeployments. A generated Render value remains associated with the service across ordinary redeployments, but replacing the service or changing the value invalidates existing guest credentials.

### Private rooms

Room release unsubscribes the session event listener and disposes the session. Finished rooms still expire after the 30-minute rematch window, including when players remain connected. Connected players receive `room.closed` with reason `finished-rematch-window-ended`, and the lobby explains that the rematch window ended.

A pending rematch vote updates the room activity time, so the rematch window is measured from that vote. Chat rate-limit entries are removed after they become idle, and the map has an upper bound.

### Called shots

An omitted call preserves the committed call. `call: null`, or an object with both identifiers explicitly null, clears it. An object containing neither identifier leaves the committed call unchanged.

Intermediate `SET_CALL` selections may contain only a ball or only a pocket. A final shot submission rejects that partial call. Final calls are checked against the discipline's ball range and against balls that are present and available on the table. Calls remain optional where the rules do not require them.

## Coordinated rollout

1. Keep production deployment on hold until this change set is approved.
2. Confirm the production service has a stable `PLAY_POOL_MP_GUEST_SECRET` and `NODE_ENV=production`.
3. Approve the frontend commit, including every new implementation and test file listed below.
4. Update the parent repository's `FrontEnd` submodule reference to the approved frontend commit. The current references differ: parent HEAD records `8e8edcb8d`, the parent index records `0b5023b90`, and the frontend checkout is `fff34c802` with uncommitted changes.
5. Deploy during a maintenance window. Matches are held in memory, so restarting the multiplayer service ends active matches.
6. Release the frontend and multiplayer server together. Cached older frontends must refresh because the updated server rejects credentials in WebSocket URLs.
7. Unsigned legacy guest identities are not converted into signed credentials. Those guests receive new signed identities and cannot reclaim seats owned by old unsigned ids.
8. Verify guest issuance, ticket connection, reconnection, and signed-in multiplayer after release.

## Proposed hardening change set

Frontend repository:

- `package.json`
- `package-lock.json`
- `render-play-pool-mp.yaml`
- `docs/play-pool-correctness-multiplayer-hardening.md`
- `services/play-pool-mp/package.json`
- `services/play-pool-mp/src/auth.js`
- `services/play-pool-mp/src/chat.js`
- `services/play-pool-mp/src/commandProxy.js`
- `services/play-pool-mp/src/guestCredentials.js`
- `services/play-pool-mp/src/privateRoomExpiry.js`
- `services/play-pool-mp/src/roomHub.js`
- `services/play-pool-mp/src/roomStore.js`
- `services/play-pool-mp/src/server.js`
- `services/play-pool-mp/src/wsTickets.js`
- `services/play-pool-mp/test/commandProxy.test.js`
- `services/play-pool-mp/test/hardening.breaker.test.js`
- `services/play-pool-mp/test/hardening.guestAuth.test.js`
- `services/play-pool-mp/test/hardening.lifecycle.test.js`
- `services/play-pool-mp/test/hardening.physicsFault.test.js`
- `services/play-pool-mp/test/hardening.recovery.test.js`
- `services/play-pool-mp/test/hardening.roomExpiry.test.js`
- `services/play-pool-mp/test/hardening.wsTicket.test.js`
- `src/components/tenball/SimplePoolGame.jsx`
- `src/components/tenball/rules/common/rotation.js`
- `src/components/tenball/session/calledShot.js`
- `src/components/tenball/session/createGameSession.js`
- `src/components/tenball/session/events.js`
- `src/components/tenball/session/shotPolicyBoundary.js`
- `src/components/tenball/online/OnlinePrivateLobby.jsx`
- `src/components/tenball/online/createMpClient.js`
- `src/components/tenball/online/createRemoteOnlineRuntime.js`
- `src/components/tenball/online/mpConfig.js`
- `src/components/tenball/online/mpIdentity.js`
- `src/components/tenball/online/onlineTableModel.js`
- `src/components/tenball/architecture/tests/baseline-perf.mjs`
- `src/components/tenball/architecture/tests/fixtureOutput.js`
- `src/components/tenball/architecture/tests/physicsParity.phase2b.test.js`
- `src/components/tenball/architecture/tests/poolPhysics.behavior.test.js`
- `src/components/tenball/architecture/tests/run-phase1.mjs`
- `src/components/tenball/architecture/tests/session.phase4b.test.js`
- `src/components/tenball/architecture/tests/session.phase4c.test.js`
- `src/components/tenball/architecture/tests/session.phase4d.test.js`
- `src/components/tenball/architecture/tests/hardening.calledShot.test.js`
- `src/components/tenball/architecture/tests/hardening.calledShotContext.test.js`
- `src/components/tenball/architecture/tests/hardening.guestIdentityClient.test.js`
- `src/components/tenball/architecture/tests/hardening.onlineFlight.test.js`
- `src/components/tenball/architecture/tests/hardening.physicsInvariants.test.js`
- `src/components/tenball/architecture/tests/hardening.pushOutMoney.test.js`
- `src/components/tenball/architecture/tests/hardening.recoveryClient.test.js`
- `src/components/tenball/architecture/tests/hardening.testDiscovery.test.js`

Parent repository:

- `.github/workflows/deploy.yml`
- `.github/workflows/render-webhook.yml`

Exclude generated files under `FrontEnd/dist/`, `FrontEnd/public/item-share/FRPL-0020.html`, and unrelated parent-repository changes. No commit, push, submodule pointer change, or deployment was performed.

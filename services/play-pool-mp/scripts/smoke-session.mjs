/**
 * Stage A — prove Node can create a GameSession from FrontEnd session modules
 * without React / browser. Does not touch local Play Pool UI.
 */
import { loadSessionApi, SESSION_MODULE_PATH } from '../src/sessionImport.js';

const {
  createGameSession,
  createCommandEnvelope,
  COMMAND_TYPES,
  SESSION_LIFECYCLE,
  SHIPPING_LOCAL_PROFILE
} = await loadSessionApi();

const session = createGameSession({
  discipline: 'nineball',
  matchSeed: 'phase8-smoke-session',
  policyProfile: SHIPPING_LOCAL_PROFILE,
  players: [
    { id: 'p1', seat: 1, controller: 'human' },
    { id: 'p2', seat: 2, controller: 'human' }
  ],
  recoveryPolicy: { allowHostRestart: true }
});

const start = session.dispatch(
  createCommandEnvelope({
    commandId: 'p8_smoke_start',
    type: COMMAND_TYPES.START_MATCH,
    expectedStateVersion: session.getSnapshot().stateVersion,
    payload: { breakerSeat: 1 }
  }),
  { actorId: 'host', allowSystem: true, adapter: 'phase8-smoke' }
);

if (!start.ok) {
  console.error('START_MATCH failed', start);
  process.exit(1);
}

const life = session.getLifecycle();
if (life !== SESSION_LIFECYCLE.RACK_ACTIVE && life !== 'rack_active') {
  console.error('Unexpected lifecycle after start:', life);
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  stage: 'A',
  discipline: 'nineball',
  lifecycle: life,
  stateVersion: session.getSnapshot().stateVersion,
  sessionId: session.getSnapshot().sessionId,
  sessionModule: SESSION_MODULE_PATH
}, null, 2));

/**
 * Integrated renderer architecture guards.
 * These tests cover projection, tip conversion, prediction markers,
 * quality math, guide reuse and production wiring. They do not replace
 * the live GameSession regression suites.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { englishFromControl } from '../../constants.js';
import { tipFromCoachEnglish } from '../../coach/shotCoach.js';
import { createSessionMatchRuntime } from '../../session/host/createSessionMatchRuntime.js';
import { applyProjection, createRoomModel } from '../../renderers/roomModel.js';
import { roomTipFromEnglish, roomCueTipOffset } from '../../renderers/roomTip.js';
import { predictedContactFromTrajectories } from '../../renderers/roomGhost.js';
import {
  computeRoomBufferSize,
  nextEcoAdapt,
  ROOM_QUALITY_PROFILES
} from '../../renderers/roomQuality.js';
import { createRoomGuides } from '../../renderers/roomGuides.js';
import { projectRoomPointer } from '../../renderers/roomProjection.js';
import {
  PRODUCTION_RUNTIME_ASSETS,
  PRODUCTION_MAP_FILES,
  PRODUCTION_BALL_FILES
} from '../../../../../scripts/playPool3dStaticPlugin.js';

const here = dirname(fileURLToPath(import.meta.url));
const front = join(here, '..', '..', '..', '..', '..');
const CALL_POCKETS = [
  { id: 'top-left', callX: 18, callY: 16 },
  { id: 'top-right', callX: 582, callY: 16 },
  { id: 'bottom-left', callX: 18, callY: 284 },
  { id: 'bottom-right', callX: 582, callY: 284 },
  { id: 'top-center', callX: 300.385, callY: 11 },
  { id: 'bottom-center', callX: 300.385, callY: 287 }
];

function fakeCanvas(width = 600, height = 300) {
  return {
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height })
  };
}

function overheadCamera() {
  const camera = new T.PerspectiveCamera(43, 2, 0.012, 20);
  camera.position.set(0, 2.2, 0.001);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

describe('renderer tip conversion uses the established english face', () => {
  const cases = [
    { name: 'center', english: 0, dir: 90, tipX: 0, tipY: 0 },
    { name: 'right', english: 0.6, dir: 0, tipX: 0.6, tipY: 0 },
    { name: 'left', english: 0.6, dir: 180, tipX: -0.6, tipY: 0 },
    { name: 'draw', english: 0.6, dir: 90, tipX: 0, tipY: -0.6 },
    { name: 'follow', english: 0.6, dir: 270, tipX: 0, tipY: 0.6 },
    { name: 'right-follow', english: 0.5, dir: 315, tipX: 0.5 * Math.cos(315 * Math.PI / 180), tipY: -0.5 * Math.sin(315 * Math.PI / 180) },
    { name: 'left-draw', english: 0.5, dir: 135, tipX: 0.5 * Math.cos(135 * Math.PI / 180), tipY: -0.5 * Math.sin(135 * Math.PI / 180) }
  ];

  for (const item of cases) {
    it(`maps ${item.name} english onto the cue-ball face`, () => {
      const tip = roomTipFromEnglish(item.english, item.dir);
      const coach = tipFromCoachEnglish(item.english, item.dir);
      const physics = englishFromControl(item.english, item.dir);
      assert.ok(Math.abs(tip.tipX - coach.tipX) < 1e-9);
      assert.ok(Math.abs(tip.tipY - coach.tipY) < 1e-9);
      assert.ok(Math.abs(tip.tipX - item.tipX) < 1e-9);
      assert.ok(Math.abs(tip.tipY - item.tipY) < 1e-9);
      assert.ok(Math.abs(physics.side - tip.tipX) < 1e-9);
      assert.ok(Math.abs(physics.follow - tip.tipY) < 1e-9);
    });
  }

  it('places right english on the shooter-right side from several headings', () => {
    const tip = roomTipFromEnglish(0.7, 0);
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
      const offset = roomCueTipOffset(angle, tip, 0.028575);
      const along = offset.x * Math.cos(angle) + offset.z * Math.sin(angle);
      const right = -offset.x * Math.sin(angle) + offset.z * Math.cos(angle);
      assert.ok(Math.abs(along) < 1e-9, `heading ${angle} drifted along aim`);
      assert.ok(right > 0, `heading ${angle} right english was ${right}`);
      assert.ok(Math.abs(offset.y) < 1e-9);
    }
  });

  it('places follow above the ball and draw below it', () => {
    const follow = roomCueTipOffset(0.4, roomTipFromEnglish(0.5, 270), 0.028575);
    const draw = roomCueTipOffset(0.4, roomTipFromEnglish(0.5, 90), 0.028575);
    assert.ok(follow.y > 0);
    assert.ok(draw.y < 0);
  });
});

describe('renderer projection and prediction markers', () => {
  it('does not mutate the session projection it reads', () => {
    const runtime = createSessionMatchRuntime({
      discipline: 'eightball',
      vsComputer: false,
      breakerSeat: 1,
      matchSeed: 'renderer-immutability',
      enableAutosave: false
    });
    const snap = runtime.getSnapshot();
    const projection = {
      cueBall: { ...snap.table.cueBall },
      balls: snap.table.balls.map((ball) => ({ ...ball }))
    };
    const before = JSON.stringify(projection);
    const model = createRoomModel();
    applyProjection(model, projection, 0);
    assert.equal(JSON.stringify(projection), before);
    runtime.dispose();
  });

  it('does not change session score, version or table when a renderer reads the projection', () => {
    const runtime = createSessionMatchRuntime({
      discipline: 'eightball',
      vsComputer: true,
      breakerSeat: 1,
      matchSeed: 'renderer-preserve',
      enableAutosave: false
    });
    const before = runtime.getSnapshot();
    const beforeTable = JSON.stringify({
      cueBall: before.table.cueBall,
      balls: before.table.balls,
      wins: before.match.wins,
      stateVersion: before.stateVersion,
      rules: before.rules
    });
    const model = createRoomModel();
    applyProjection(model, { cueBall: before.table.cueBall, balls: before.table.balls }, 0);
    const after = runtime.getSnapshot();
    assert.equal(JSON.stringify({
      cueBall: after.table.cueBall,
      balls: after.table.balls,
      wins: after.match.wins,
      stateVersion: after.stateVersion,
      rules: after.rules
    }), beforeTable);
    runtime.dispose();
  });

  it('keeps GameSession identity independent of renderer choice', () => {
    const runtime = createSessionMatchRuntime({
      discipline: 'eightball',
      vsComputer: true,
      breakerSeat: 1,
      matchSeed: 'renderer-switch',
      enableAutosave: false
    });
    const first = runtime.session;
    const before = runtime.getSnapshot();
    const model = createRoomModel();
    applyProjection(model, { cueBall: before.table.cueBall, balls: before.table.balls }, 0);
    assert.equal(runtime.session, first);
    assert.equal(runtime.getSnapshot().stateVersion, before.stateVersion);
    runtime.dispose();
  });

  it('derives the ghost marker from the predicted cue collision', () => {
    const trajectories = {
      cue: {
        points: [
          { x: 100, y: 140 },
          { x: 180, y: 140, bounced: true },
          { x: 240, y: 150, collision: true }
        ]
      },
      firstObjectId: 3,
      cueRailsBeforeObject: 1
    };
    const hit = predictedContactFromTrajectories(trajectories);
    assert.equal(hit.x, 240);
    assert.equal(hit.y, 150);
    assert.equal(hit.objectId, 3);
    assert.equal(hit.railsBefore, 1);
  });

  it('does not invent a ghost marker when prediction has no contact', () => {
    assert.equal(predictedContactFromTrajectories({ cue: { points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] } }), null);
    assert.equal(predictedContactFromTrajectories(null), null);
  });

  it('maps all six pocket selections through the overhead camera', () => {
    const camera = overheadCamera();
    const canvas = fakeCanvas();
    for (const pocket of CALL_POCKETS) {
      const world = {
        x: (pocket.callX - 300.385) * (2.54 / (570.77 - 30)),
        y: 0.01,
        z: (pocket.callY - 147.34) * (2.54 / (570.77 - 30))
      };
      const projected = new T.Vector3(world.x, world.y, world.z).project(camera);
      const clientX = (projected.x * 0.5 + 0.5) * 600;
      const clientY = (-projected.y * 0.5 + 0.5) * 300;
      const hit = projectRoomPointer({
        camera,
        canvas,
        models: [],
        clientX,
        clientY
      });
      assert.equal(hit?.kind, 'pocket', `${pocket.id} was ${hit?.kind}`);
      assert.equal(hit.pocketId, pocket.id);
      assert.equal(hit.x, pocket.callX);
      assert.equal(hit.y, pocket.callY);
    }
  });

  it('selects a visible ball mesh before the felt plane', () => {
    const camera = overheadCamera();
    const canvas = fakeCanvas();
    const mesh = new T.Mesh(new T.SphereGeometry(0.028575, 12, 8));
    mesh.position.set(0, 0.028575, 0);
    mesh.updateMatrixWorld();
    const projected = mesh.position.clone().project(camera);
    const hit = projectRoomPointer({
      camera,
      canvas,
      models: [{ b: mesh, tableX: 300.385, tableY: 147.34, ballId: 'cue' }],
      clientX: (projected.x * 0.5 + 0.5) * 600,
      clientY: (-projected.y * 0.5 + 0.5) * 300
    });
    assert.equal(hit?.kind, 'ball');
    assert.equal(hit.ballId, 'cue');
  });

  it('selects a visible ball from a raised Table camera', () => {
    const camera = new T.PerspectiveCamera(43, 2, 0.012, 20);
    camera.position.set(0, 1.15, 1.35);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const canvas = fakeCanvas();
    const mesh = new T.Mesh(new T.SphereGeometry(0.028575, 12, 8));
    mesh.position.set(0.12, 0.028575, -0.08);
    mesh.updateMatrixWorld();
    const projected = mesh.position.clone().project(camera);
    const hit = projectRoomPointer({
      camera,
      canvas,
      models: [{ b: mesh, tableX: 326.2, tableY: 130.1, ballId: 1 }],
      clientX: (projected.x * 0.5 + 0.5) * 600,
      clientY: (-projected.y * 0.5 + 0.5) * 300
    });
    assert.equal(hit?.kind, 'ball');
    assert.equal(hit.ballId, 1);
  });

  it('returns felt coordinates that ball-in-hand dragging can use', () => {
    const camera = overheadCamera();
    const canvas = fakeCanvas();
    const hit = projectRoomPointer({
      camera,
      canvas,
      models: [],
      clientX: 300,
      clientY: 150
    });
    assert.equal(hit?.kind, 'felt');
    assert.equal(hit.onTable, true);
    assert.ok(Number.isFinite(hit.x) && Number.isFinite(hit.y));
  });
});

describe('renderer quality and guide reuse', () => {
  it('computes Balanced stationary buffers above the aiming buffer', () => {
    const aim = computeRoomBufferSize({ width: 420, height: 290, dpr: 1, factor: ROOM_QUALITY_PROFILES.Balanced.aim });
    const still = computeRoomBufferSize({ width: 420, height: 290, dpr: 1, factor: ROOM_QUALITY_PROFILES.Balanced.still });
    assert.equal(aim.width, 420);
    assert.equal(still.width, 630);
    assert.ok(still.width > aim.width);
  });

  it('keeps Eco adaptation moving after sustained samples', () => {
    let adapt = 1;
    for (let i = 0; i < 6; i += 1) adapt = nextEcoAdapt(adapt, 0.75, 40);
    assert.ok(adapt < 1);
    assert.ok(adapt >= 0.75);
    const recovered = nextEcoAdapt(adapt, 0.75, 16);
    assert.ok(recovered > adapt);
  });

  it('does not rebuild unchanged guide geometry', () => {
    const scene = new T.Scene();
    const guides = createRoomGuides(scene);
    const trajectories = {
      cue: { points: [{ x: 80, y: 90 }, { x: 160, y: 90 }] },
      1: { points: [{ x: 160, y: 90 }, { x: 180, y: 96 }, { x: 200, y: 102 }, { x: 220, y: 110 }] },
      firstObjectId: 1
    };
    const markers = { kitchen: null, rings: [{ x: 160, y: 90, r: 12, color: 0x33ff66, dashed: true }] };
    guides.update(trajectories, true, markers);
    const first = guides.stats().rebuilds;
    guides.update(trajectories, true, markers);
    guides.update(trajectories, true, markers);
    assert.equal(guides.stats().rebuilds, first);
    guides.update({
      ...trajectories,
      cue: { points: [{ x: 80, y: 90 }, { x: 170, y: 95 }] }
    }, true, markers);
    assert.ok(guides.stats().rebuilds > first);
    guides.update({
      ...trajectories,
      2: { points: [{ x: 200, y: 110 }, { x: 240, y: 150 }, { x: 260, y: 170 }, { x: 280, y: 190 }], color: '#2244aa' }
    }, true, markers);
    assert.equal(guides.stats().pathCount, 2);
    assert.equal(guides.stats().objectVisible, true);
    guides.dispose();
  });
});

describe('renderer production wiring', () => {
  it('uses the established tip conversion in SimplePoolGame', () => {
    const source = readFileSync(join(front, 'src/components/tenball/SimplePoolGame.jsx'), 'utf8');
    assert.match(source, /roomTipFromEnglish/);
    assert.doesNotMatch(source, /tipX: Math\.sin\(\(\(sideCueActive/);
    assert.match(source, /predictedContactFromTrajectories/);
    assert.match(source, /setRoomMountKey/);
    const controls = readFileSync(join(front, 'src/components/tenball/renderers/RendererLabControls.jsx'), 'utf8');
    assert.match(controls, /Retry 3D/);
  });

  it('separates scene activity from idle refinement and Eco sampling', () => {
    const view = readFileSync(join(front, 'src/components/tenball/renderers/RoomTableView.jsx'), 'utf8');
    const quality = readFileSync(join(front, 'src/components/tenball/renderers/roomQuality.js'), 'utf8');
    assert.match(view, /activityUntil/);
    assert.match(view, /quality\.refine/);
    assert.match(view, /sceneActive/);
    assert.match(quality, /motionSamples/);
    assert.doesNotMatch(quality, /frames\.length % 48/);
  });

  it('keeps online multiplayer on the existing SimplePoolGame mount without 3D wiring', () => {
    const source = readFileSync(join(front, 'src/components/tenball/online/OnlinePrivateLobby.jsx'), 'utf8');
    assert.match(source, /<SimplePoolGame/);
    assert.doesNotMatch(source, /allowRoomRenderer/);
  });

  it('keeps public play from enabling the room renderer unless admin or lab', () => {
    const tutorial = readFileSync(join(front, 'src/components/TenBallTutorial.jsx'), 'utf8');
    const app = readFileSync(join(front, 'src/App.jsx'), 'utf8');
    assert.match(tutorial, /allowRoomRenderer=\{rendererLab \|\| canAdmin\}/);
    assert.match(app, /path="\/play-pool\/renderers"/);
    assert.match(app, /Navigate to="\/play-pool"/);
  });

  it('copies only the production runtime allowlist', () => {
    const plugin = readFileSync(join(front, 'scripts/playPool3dStaticPlugin.js'), 'utf8');
    assert.match(plugin, /PRODUCTION_RUNTIME_ASSETS/);
    assert.doesNotMatch(plugin, /copyDir\(experiment/);
    assert.equal(PRODUCTION_MAP_FILES.length, 7);
    assert.equal(PRODUCTION_BALL_FILES.length, 15);
    for (const asset of PRODUCTION_RUNTIME_ASSETS) {
      assert.equal(existsSync(asset.source), true, asset.urlPath);
    }
  });
});

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef
} from 'react';
import { setup } from './roomScene.js';
import { applyProjection, createRoomModel, tableToWorld } from './roomModel.js';
import { createRoomCamera } from './roomCamera.js';
import { createRoomQuality } from './roomQuality.js';
import { createRoomGuides } from './roomGuides.js';
import { projectRoomPointer } from './roomProjection.js';
import styles from './RoomTableView.module.css';

function releaseRenderer(renderer) {
  if (!renderer) return;
  try {
    renderer.forceContextLoss?.();
  } catch {
    /* ignore */
  }
  renderer.dispose();
}

function releaseEnv(env) {
  if (!env) return;
  try {
    env.dispose?.();
  } catch {
    releaseRenderer(env.renderer);
  }
}

const RoomTableView = forwardRef(function RoomTableView({ onReady, onError, active = true }, ref) {
  const hostRef = useRef(null);
  const apiRef = useRef(null);
  const startLoopRef = useRef(() => {});
  const activeRef = useRef(active);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  activeRef.current = active;
  onReadyRef.current = onReady;
  onErrorRef.current = onError;

  useImperativeHandle(ref, () => ({
    sync(projection) {
      apiRef.current?.sync(projection);
    },
    resize() {
      apiRef.current?.resize();
    },
    projectPointer(clientX, clientY) {
      return apiRef.current?.projectPointer(clientX, clientY) || null;
    },
    setView(view) {
      apiRef.current?.setView(view);
    },
    setQuality(name) {
      apiRef.current?.setQuality(name);
    },
    orbitBy(dx, dy) {
      apiRef.current?.orbitBy(dx, dy);
    },
    zoomBy(deltaY) {
      apiRef.current?.zoomBy(deltaY);
    },
    diagnostics() {
      return apiRef.current?.diagnostics?.() || null;
    }
  }), []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let disposed = false;
    let raf = 0;
    let env = null;
    let camera = null;
    let quality = null;
    let guides = null;
    let activityUntil = 0;
    const model = createRoomModel();
    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas;
    host.appendChild(canvas);

    const frameTimes = [];
    let last = performance.now();
    let latest = null;

    const markActivity = (now = performance.now()) => {
      activityUntil = now + 240;
    };

    const cleanup = () => {
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      guides?.dispose();
      releaseEnv(env);
      env = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
      apiRef.current = null;
      startLoopRef.current = () => {};
    };

    setup(canvas, model).then((created) => {
      if (disposed) {
        releaseEnv(created);
        return;
      }
      env = created;
      model.roll = created.roll;
      camera = createRoomCamera(env, host);
      quality = createRoomQuality(env, canvas, host);
      guides = createRoomGuides(env.scene);
      quality.select('Balanced');
      camera.cameraMode('high', true);
      camera.update(0, performance.now(), tableToWorld(model.cue.x, model.cue.y), 0, true);
      markActivity();

      const loop = (now) => {
        if (disposed || !env) return;
        if (!activeRef.current) {
          raf = 0;
          return;
        }
        const dt = Math.max(0, Math.min(200, now - last));
        last = now;
        frameTimes.push(dt);
        if (frameTimes.length > 90) frameTimes.shift();
        const moving = Boolean(latest?.moving);
        const cueWorld = tableToWorld(model.cue.x, model.cue.y);
        const cameraBusy = camera.update(dt, now, cueWorld, model.game.angle);
        const sceneActive = moving || cameraBusy || now < activityUntil;
        if (sceneActive) {
          quality.active(now, moving, frameTimes);
          env.sync(now, 0);
          guides.update(latest?.trajectories, Boolean(latest?.showGuides), latest?.markers || null, latest?.guidePaint || null);
          env.renderer.render(env.scene, env.camera);
        } else if (quality.refine(now)) {
          env.sync(now, 0);
          guides.update(latest?.trajectories, Boolean(latest?.showGuides), latest?.markers || null, latest?.guidePaint || null);
          env.renderer.render(env.scene, env.camera);
        }
        raf = requestAnimationFrame(loop);
      };

      const startLoop = () => {
        if (disposed || !env || raf || !activeRef.current) return;
        last = performance.now();
        markActivity();
        raf = requestAnimationFrame(loop);
      };
      startLoopRef.current = startLoop;

      let qualityName = 'Balanced';
      apiRef.current = {
        sync(projection) {
          latest = projection || null;
          const now = performance.now();
          applyProjection(model, projection, now);
          model.game.angle = Number(projection?.aimAngle) || 0;
          model.game.moving = Boolean(projection?.moving);
          model.game.placing = Boolean(projection?.placing);
          if (projection?.tip) model.game.tip = projection.tip;
          markActivity(now);
        },
        resize() {
          quality?.select(qualityName);
          markActivity();
        },
        projectPointer(clientX, clientY) {
          const hit = projectRoomPointer({
            camera: env.camera,
            canvas,
            models: env.models.map((entry, index) => ({
              b: entry.b,
              tableX: model.balls[index].x,
              tableY: model.balls[index].y,
              ballId: model.balls[index].id
            })),
            clientX,
            clientY
          });
          return hit;
        },
        setView(view) {
          camera.cameraMode(view);
          markActivity();
        },
        setQuality(name) {
          qualityName = name;
          quality.select(name);
          markActivity();
        },
        orbitBy(dx, dy) {
          camera.orbitBy(dx, dy);
          markActivity();
        },
        zoomBy(deltaY) {
          camera.zoomBy(deltaY);
          markActivity();
        },
        diagnostics() {
          const gl = env?.renderer?.getContext?.();
          return {
            buffer: quality?.snapshot?.() || { width: canvas.width, height: canvas.height },
            guides: guides?.stats?.() || null,
            contextLost: Boolean(gl?.isContextLost?.()),
            memory: env?.renderer?.info?.memory || null
          };
        }
      };
      startLoop();
      onReadyRef.current?.();
    }).catch((error) => {
      if (!disposed) onErrorRef.current?.(error);
    });

    return cleanup;
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    apiRef.current?.resize?.();
    startLoopRef.current?.();
    return undefined;
  }, [active]);

  return (
    <div
      ref={hostRef}
      className={`${styles.host}${active ? '' : ` ${styles.hostHidden}`}`}
      aria-hidden="true"
    />
  );
});

export default RoomTableView;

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

const RoomTableView = forwardRef(function RoomTableView({ onReady, onError }, ref) {
  const hostRef = useRef(null);
  const apiRef = useRef(null);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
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
    const model = createRoomModel();
    const canvas = document.createElement('canvas');
    canvas.className = styles.canvas;
    host.appendChild(canvas);

    const frameTimes = [];
    let last = performance.now();
    let latest = null;

    const cleanup = () => {
      disposed = true;
      cancelAnimationFrame(raf);
      guides?.dispose();
      if (env?.renderer) {
        try {
          env.renderer.forceContextLoss?.();
        } catch {
          /* ignore */
        }
        env.renderer.dispose();
      }
      if (canvas.parentNode === host) host.removeChild(canvas);
      apiRef.current = null;
    };

    setup(canvas, model).then((created) => {
      if (disposed) {
        created.renderer.dispose();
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

      const loop = (now) => {
        if (disposed || !env) return;
        const dt = Math.max(0, Math.min(200, now - last));
        last = now;
        frameTimes.push(dt);
        if (frameTimes.length > 90) frameTimes.shift();
        const moving = Boolean(latest?.moving);
        quality.active(now, moving, frameTimes);
        env.sync(now, 0);
        guides.update(latest?.trajectories, Boolean(latest?.showGuides), latest?.markers || null);
        const cueWorld = tableToWorld(model.cue.x, model.cue.y);
        camera.update(dt, now, cueWorld, model.game.angle);
        env.renderer.render(env.scene, env.camera);
        if (!moving) quality.refine(now);
        raf = requestAnimationFrame(loop);
      };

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
        },
        resize() {
          quality?.select(qualityName);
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
        },
        setQuality(name) {
          qualityName = name;
          quality.select(name);
        },
        orbitBy(dx, dy) {
          camera.orbitBy(dx, dy);
        },
        zoomBy(deltaY) {
          camera.zoomBy(deltaY);
        }
      };
      raf = requestAnimationFrame(loop);
      onReadyRef.current?.();
    }).catch((error) => {
      if (!disposed) onErrorRef.current?.(error);
    });

    return cleanup;
  }, []);

  return <div ref={hostRef} className={styles.host} aria-hidden="true" />;
});

export default RoomTableView;

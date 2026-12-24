/**
 * G2 Enhanced table — Three.js Predator cloth + phenolic balls.
 * Presentation only: sync from GameSession / flight projection.
 *
 * Play path prioritizes main-thread responsiveness:
 * on-demand renders, lighter lights, deferred ball texture builds.
 */
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef
} from 'react';
import * as THREE from 'three';
import { TABLE_WIDTH, TABLE_HEIGHT, BALL_RADIUS } from '../constants.js';
import { BALL_COLORS, makeCeilingEnv } from './ballTextures.js';
import { createBall } from './createBall.js';
import { buildTable } from './table.js';
import styles from './EnhancedTableView.module.css';

const TABLE_W = TABLE_WIDTH;
const TABLE_H = TABLE_HEIGHT;
const BALL_R = BALL_RADIUS;
/** Yield between ball texture builds so Windows does not mark the tab Not Responding. */
const BALL_BUILD_YIELD_MS = 0;

function ballKind(n) {
  if (n >= 1 && n <= 7) return 'solid';
  if (n === 8) return 'solid';
  return 'stripe';
}

function makeSpec(id) {
  if (id === 'cue' || id === 0) return { id: 'cue', kind: 'cue' };
  const n = Number(id);
  const color = BALL_COLORS[n] || '#888888';
  return {
    id: n,
    kind: ballKind(n),
    number: n,
    base: color,
    stripe: color
  };
}

function yieldFrame() {
  return new Promise((resolve) => {
    setTimeout(resolve, BALL_BUILD_YIELD_MS);
  });
}

const EnhancedTableView = forwardRef(function EnhancedTableView({ onReady, onError, hidden = false }, ref) {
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
    }
  }), []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let renderer = null;
    let disposed = false;
    let raf = 0;
    let dirty = false;
    let ro = null;
    /** @type {Map<string|number, object>} */
    const byId = new Map();
    /** @type {THREE.Scene | null} */
    let scene = null;
    /** @type {Set<string|number>} */
    const building = new Set();

    const cleanup = () => {
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      ro?.disconnect();
      apiRef.current = null;
      for (const body of byId.values()) {
        scene?.remove(body.group);
        if (!body.sharedGeometry) body.mesh.geometry?.dispose?.();
        if (body.mesh.material?.map) body.mesh.material.map.dispose?.();
        if (body.mesh.material?.roughnessMap) body.mesh.material.roughnessMap.dispose?.();
        if (body.mesh.material?.dispose) body.mesh.material.dispose();
      }
      byId.clear();
      if (renderer) {
        try {
          // Release the browser WebGL slot promptly (Chrome caps ~16 per origin).
          renderer.forceContextLoss?.();
        } catch {
          /* ignore */
        }
        renderer.dispose();
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement);
        }
      }
    };

    const requestRender = () => {
      dirty = true;
      if (disposed || raf) return;
      raf = requestAnimationFrame(frame);
    };

    function frame() {
      raf = 0;
      if (disposed || !renderer || !scene) return;
      if (!dirty) return;
      dirty = false;
      renderer.render(scene, camera);
    }

    let camera;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        alpha: false
      });
      // Cap DPR — retina 2x with Physical/Standard balls was a major hitch source
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.shadowMap.enabled = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      host.appendChild(renderer.domElement);
      Object.assign(renderer.domElement.style, {
        display: 'block',
        width: '100%',
        height: '100%',
        borderRadius: '5px'
      });
      // If Chrome reclaims this context (another tab / GPU pressure), fall back to Classic.
      renderer.domElement.addEventListener('webglcontextlost', (ev) => {
        ev.preventDefault();
        if (disposed) return;
        console.warn('[enhanced] WebGL context lost — Classic fallback');
        cleanup();
        onErrorRef.current?.(new Error('webgl-context-lost'));
      }, { once: true });

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a0d12);
      scene.environment = makeCeilingEnv(renderer);

      camera = new THREE.OrthographicCamera(
        -TABLE_W / 2,
        TABLE_W / 2,
        TABLE_H / 2,
        -TABLE_H / 2,
        1,
        2000
      );
      camera.position.set(TABLE_W / 2, 420, TABLE_H / 2);
      camera.up.set(0, 0, -1);
      camera.lookAt(TABLE_W / 2, 0, TABLE_H / 2);

      scene.add(new THREE.AmbientLight(0xdde4f2, 0.35));
      scene.add(new THREE.HemisphereLight(0xf7f9ff, 0x123024, 0.7));

      const key = new THREE.DirectionalLight(0xfff2dc, 1.55);
      key.position.set(TABLE_W * 0.32, 250, TABLE_H * 0.18);
      key.castShadow = false;
      scene.add(key);

      buildTable(scene, renderer, { TABLE_W, TABLE_H });

      const _dq = new THREE.Quaternion();
      const _axis = new THREE.Vector3();

      function ensureBallSync(id) {
        const keyId = id === 0 ? 'cue' : id;
        let body = byId.get(keyId);
        if (body) return body;
        const built = createBall(makeSpec(keyId), BALL_R, renderer, 'play');
        scene.add(built.group);
        built.group.visible = false;
        const quat = built.mesh.quaternion.clone();
        body = {
          id: keyId,
          mesh: built.mesh,
          group: built.group,
          sharedGeometry: Boolean(built.sharedGeometry),
          updatePresentation: built.updatePresentation,
          x: 0,
          y: 0,
          spinFollow: 0,
          spinSide: 0,
          quat,
          _px: null,
          _py: null
        };
        byId.set(keyId, body);
        return body;
      }

      async function ensureBallAsync(id) {
        const keyId = id === 0 ? 'cue' : id;
        if (byId.has(keyId) || building.has(keyId)) return byId.get(keyId);
        building.add(keyId);
        await yieldFrame();
        if (disposed) return null;
        const body = ensureBallSync(keyId);
        building.delete(keyId);
        requestRender();
        return body;
      }

      function applyRoll(body, x, y) {
        if (body._px == null) {
          body._px = x;
          body._py = y;
        }
        const dx = x - body._px;
        const dy = y - body._py;
        body._px = x;
        body._py = y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.0005) return;
        _axis.set(-dy, 0, dx).normalize();
        _dq.setFromAxisAngle(_axis, dist / BALL_R);
        body.quat.premultiply(_dq);
        const follow = body.spinFollow || 0;
        if (Math.abs(follow) > 0.02) {
          _dq.setFromAxisAngle(_axis, follow * dist / BALL_R * 0.35);
          body.quat.premultiply(_dq);
        }
        const side = body.spinSide || 0;
        if (Math.abs(side) > 0.02) {
          _axis.set(0, 1, 0);
          _dq.setFromAxisAngle(_axis, side * dist / BALL_R * 0.25);
          body.quat.premultiply(_dq);
        }
      }

      function syncOne(id, src) {
        let body = byId.get(id === 0 ? 'cue' : id);
        if (!body) {
          // Build missing balls off the critical path so first Enhanced sync cannot freeze UI
          void ensureBallAsync(id).then((created) => {
            if (!created || disposed || !src) return;
            syncOne(id, src);
            requestRender();
          });
          return;
        }
        const visible = src && src.visible !== false && !src.pocketed;
        body.group.visible = Boolean(visible);
        if (!visible) {
          body._px = null;
          body._py = null;
          return;
        }
        const x = Number(src.x) || 0;
        const y = Number(src.y) || 0;
        body.spinFollow = Number(src.spinFollow) || 0;
        body.spinSide = Number(src.spinSide) || 0;
        applyRoll(body, x, y);
        body.x = x;
        body.y = y;
        body.updatePresentation(x, y, body.quat);
      }

      function sync(projection) {
        if (disposed || !projection) return;
        const seen = new Set();
        if (projection.cueBall) {
          syncOne('cue', projection.cueBall);
          seen.add('cue');
        }
        const balls = Array.isArray(projection.balls) ? projection.balls : [];
        for (const b of balls) {
          if (b == null || b.id == null) continue;
          syncOne(b.id, b);
          seen.add(b.id);
        }
        for (const [id, body] of byId) {
          if (!seen.has(id)) {
            body.group.visible = false;
            body._px = null;
            body._py = null;
          }
        }
        requestRender();
      }

      function resize() {
        if (disposed || !renderer) return;
        const hostW = Math.max(1, host.clientWidth);
        const hostH = Math.max(1, host.clientHeight);
        const targetAr = TABLE_W / TABLE_H;
        const hostAr = hostW / hostH;
        let vw = hostW;
        let vh = hostH;
        let vx = 0;
        let vy = 0;
        // Letterbox if the host is not table aspect — never stretch balls into ovals.
        if (hostAr > targetAr + 0.001) {
          vw = hostH * targetAr;
          vx = (hostW - vw) / 2;
        } else if (hostAr < targetAr - 0.001) {
          vh = hostW / targetAr;
          vy = (hostH - vh) / 2;
        }
        renderer.setSize(hostW, hostH, false);
        renderer.setViewport(vx, vy, vw, vh);
        renderer.setScissor(vx, vy, vw, vh);
        renderer.setScissorTest(true);
        camera.updateProjectionMatrix();
        requestRender();
      }

      ro = new ResizeObserver(() => resize());
      ro.observe(host);
      resize();

      apiRef.current = { sync, resize };
      // Scene is usable — Classic can hide. Balls populate progressively without blocking.
      onReadyRef.current?.();

      // Prefetch common rack balls in the background
      void (async () => {
        const order = ['cue', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
        for (const id of order) {
          if (disposed) return;
          await ensureBallAsync(id);
        }
        requestRender();
      })();
    } catch (err) {
      console.error('[enhanced] WebGL init failed', err);
      cleanup();
      onErrorRef.current?.(err);
      return undefined;
    }

    return cleanup;
  }, []);

  useEffect(() => {
    if (hidden) return undefined;
    apiRef.current?.resize?.();
    return undefined;
  }, [hidden]);

  return (
    <div
      ref={hostRef}
      className={`${styles.host}${hidden ? ` ${styles.hostHidden}` : ''}`}
      aria-hidden="true"
    />
  );
});

export default EnhancedTableView;

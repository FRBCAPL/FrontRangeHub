/**
 * Serve the experimental Play Pool 3D pages and their read-only assets.
 * The pages import /three, /physics, /maps, /balls, /table.glb and /resin.png.
 */
import { createReadStream, cpSync, existsSync, mkdirSync, statSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const front = path.resolve(here, '..');
const experiment = path.join(front, 'experiments', 'play-pool-3d');
const art = path.join(front, 'experiments', 'hero-table');

const roots = {
  'play-pool-3d': experiment,
  three: path.join(front, 'node_modules', 'three'),
  maps: path.join(art, 'studio-study', 'assets', 'browser'),
  balls: path.join(art, 'assets', 'textures'),
  physics: path.join(front, 'src', 'components', 'tenball')
};

const physicsFiles = new Set([
  'constants.js',
  'shotPowerDifficulty.js',
  'engine/poolPhysics.js',
  'strokeLab/labConfig.js',
  'strokeLab/strokeMath.js',
  'strokeLab/tipEnglish.js',
  'gameRules.js',
  'matchFormat.js',
  'computerOpponent.js',
  'eightBallLogic.js',
  'onePocketLogic.js',
  'shotPowerSuggestion.js',
  'admin/playPoolAdminStore.js'
]);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm'
};

function allowedPhysics(part) {
  return physicsFiles.has(part) || part.startsWith('session/') || part.startsWith('rules/');
}

function resolveRequest(urlPath) {
  const clean = decodeURIComponent((urlPath || '').split('?')[0]).replace(/^\/+/, '');
  if (clean === 'table.glb') return path.join(art, 'comparison', 'D.glb');
  if (clean === 'resin.png') return path.join(art, 'corner-lab', 'resin.png');

  const slash = clean.indexOf('/');
  const prefix = slash === -1 ? clean : clean.slice(0, slash);
  const part = slash === -1 ? '' : clean.slice(slash + 1);
  const root = roots[prefix];
  if (!root) return null;
  if (prefix === 'physics' && !allowedPhysics(part)) return null;

  const target = path.resolve(root, part || 'index.html');
  if (!target.startsWith(root)) return null;
  if (!existsSync(target) || !statSync(target).isFile()) return null;
  if (prefix !== 'three' && !mime[path.extname(target)]) return null;
  return target;
}

function attach(server) {
  server.middlewares.use((req, res, next) => {
    const file = resolveRequest(req.url || '');
    if (!file) {
      next();
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    createReadStream(file).pipe(res);
  });
}

function copyDir(from, to) {
  if (!existsSync(from)) return;
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}

export function playPool3dStaticPlugin() {
  return {
    name: 'play-pool-3d-static',
    configureServer: attach,
    configurePreviewServer: attach,
    closeBundle() {
      const dist = path.join(front, 'dist');
      copyDir(experiment, path.join(dist, 'play-pool-3d'));
      copyDir(path.join(front, 'node_modules', 'three'), path.join(dist, 'three'));
      copyDir(path.join(art, 'studio-study', 'assets', 'browser'), path.join(dist, 'maps'));
      copyDir(path.join(art, 'assets', 'textures'), path.join(dist, 'balls'));
      const physicsOut = path.join(dist, 'physics');
      for (const file of physicsFiles) {
        const src = path.join(roots.physics, file);
        if (!existsSync(src)) continue;
        const dest = path.join(physicsOut, file);
        mkdirSync(path.dirname(dest), { recursive: true });
        cpSync(src, dest);
      }
      copyDir(path.join(roots.physics, 'session'), path.join(physicsOut, 'session'));
      copyDir(path.join(roots.physics, 'rules'), path.join(physicsOut, 'rules'));
      copyDir(path.join(roots.physics, 'engine'), path.join(physicsOut, 'engine'));
      copyDir(path.join(roots.physics, 'strokeLab'), path.join(physicsOut, 'strokeLab'));
      mkdirSync(dist, { recursive: true });
      cpSync(path.join(art, 'comparison', 'D.glb'), path.join(dist, 'table.glb'));
      cpSync(path.join(art, 'corner-lab', 'resin.png'), path.join(dist, 'resin.png'));
    }
  };
}

/**
 * Serve Play Pool 3D runtime assets and, in development only, historical
 * experiment pages. Production builds copy an explicit runtime allowlist.
 */
import { createReadStream, copyFileSync, existsSync, mkdirSync, statSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const front = path.resolve(here, '..');
const experiment = path.join(front, 'experiments', 'play-pool-3d');
const art = path.join(front, 'experiments', 'hero-table');
const mapsRoot = path.join(art, 'studio-study', 'assets', 'browser');
const ballsRoot = path.join(art, 'assets', 'textures');

export const PRODUCTION_MAP_FILES = [
  'concrete-wall-color.jpg',
  'plaster-color.jpg',
  'floor-color.jpg',
  'walnut-color.jpg',
  'training-diagram.png',
  'cloth-blue.jpg',
  'maple-color.jpg'
];

export const PRODUCTION_BALL_FILES = Array.from({ length: 15 }, (_, index) => `ball-${index + 1}.png`);

export const PRODUCTION_RUNTIME_ASSETS = [
  { urlPath: 'table.glb', source: path.join(art, 'comparison', 'D.glb') },
  { urlPath: 'resin.png', source: path.join(art, 'corner-lab', 'resin.png') },
  ...PRODUCTION_MAP_FILES.map((name) => ({
    urlPath: `maps/${name}`,
    source: path.join(mapsRoot, name)
  })),
  ...PRODUCTION_BALL_FILES.map((name) => ({
    urlPath: `balls/${name}`,
    source: path.join(ballsRoot, name)
  }))
];

const runtimeByUrl = new Map(PRODUCTION_RUNTIME_ASSETS.map((asset) => [asset.urlPath, asset.source]));

const roots = {
  'play-pool-3d': experiment,
  three: path.join(front, 'node_modules', 'three'),
  maps: mapsRoot,
  balls: ballsRoot,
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

function sendFile(res, file) {
  res.statusCode = 200;
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  createReadStream(file).pipe(res);
}

function resolveRuntime(urlPath) {
  const clean = decodeURIComponent((urlPath || '').split('?')[0]).replace(/^\/+/, '');
  const source = runtimeByUrl.get(clean);
  if (!source || !existsSync(source) || !statSync(source).isFile()) return null;
  return source;
}

function resolveExperiment(urlPath) {
  const clean = decodeURIComponent((urlPath || '').split('?')[0]).replace(/^\/+/, '');
  const runtime = resolveRuntime(clean);
  if (runtime) return runtime;

  const slash = clean.indexOf('/');
  const prefix = slash === -1 ? clean : clean.slice(0, slash);
  const part = slash === -1 ? '' : clean.slice(slash + 1);
  const root = roots[prefix];
  if (!root) return null;
  if (prefix === 'physics' && !allowedPhysics(part)) return null;
  if (prefix === 'maps' && !PRODUCTION_MAP_FILES.includes(part)) return null;
  if (prefix === 'balls' && !PRODUCTION_BALL_FILES.includes(part) && part !== 'ball-cue.png') return null;

  const target = path.resolve(root, part || 'index.html');
  if (!target.startsWith(root)) return null;
  if (!existsSync(target) || !statSync(target).isFile()) return null;
  if (prefix !== 'three' && !mime[path.extname(target)]) return null;
  return target;
}

function attach(server, resolveRequest) {
  server.middlewares.use((req, res, next) => {
    const file = resolveRequest(req.url || '');
    if (!file) {
      next();
      return;
    }
    sendFile(res, file);
  });
}

function copyRuntimeAssets(dist) {
  for (const asset of PRODUCTION_RUNTIME_ASSETS) {
    if (!existsSync(asset.source)) continue;
    const dest = path.join(dist, asset.urlPath);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(asset.source, dest);
  }
}

export function playPool3dStaticPlugin() {
  let outDir = path.join(front, 'dist');
  return {
    name: 'play-pool-3d-static',
    configResolved(config) {
      outDir = path.resolve(config.root || front, config.build.outDir || 'dist');
    },
    configureServer(server) {
      attach(server, resolveExperiment);
    },
    configurePreviewServer(server) {
      attach(server, resolveRuntime);
    },
    closeBundle() {
      copyRuntimeAssets(outDir);
    }
  };
}

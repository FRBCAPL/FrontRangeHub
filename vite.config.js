import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'
import { existsSync, mkdirSync, copyFileSync } from 'fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const rootApps = path.join(repoRoot, 'apps')
const frontEndApps = path.join(__dirname, 'apps')
const rootShared = path.join(repoRoot, 'shared')
const frontEndShared = path.join(__dirname, 'shared')
// Local monorepo: Vite lives in FrontEnd/, prefer parent apps/ + shared/.
// On Render/CI: ALWAYS use apps/ + shared/ next to this file (the git checkout).
// Otherwise a leftover ../apps outside the checkout can shadow what you just pushed,
// so copy → push → deploy looks like it "didn't update."
const onDeployHost = Boolean(process.env.RENDER || process.env.CI)
const folderName = path.basename(__dirname)
const localMonorepo =
  !onDeployHost &&
  (folderName === 'FrontEnd' || folderName === 'Frontend') &&
  existsSync(rootApps)
const appsDir = localMonorepo ? rootApps : existsSync(frontEndApps) ? frontEndApps : rootApps
const sharedDir = localMonorepo
  ? existsSync(rootShared) ? rootShared : frontEndShared
  : existsSync(frontEndShared) ? frontEndShared : rootShared
if (typeof process !== 'undefined') {
  console.log(
    '[vite] @apps resolved to:',
    appsDir,
    localMonorepo ? '(local monorepo root apps)' : '(checkout apps — deploy-safe)'
  )
  if (process.env.NODE_ENV === 'production' || onDeployHost) {
    console.log(
      '[vite] @shared resolved to:',
      sharedDir,
      localMonorepo ? '(local monorepo root shared)' : '(checkout shared — deploy-safe)'
    )
  }
}

/** Copy pdf.js worker so the by-laws viewer can draw pages without Chrome's PDF/Adobe bar. */
function copyPdfWorkerPlugin() {
  const src = path.join(__dirname, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.js')
  const destDir = path.join(__dirname, 'public', 'usapl')
  const dest = path.join(destDir, 'pdf.worker.min.js')
  return {
    name: 'copy-pdf-worker',
    buildStart() {
      if (!existsSync(src)) return
      mkdirSync(destDir, { recursive: true })
      copyFileSync(src, dest)
    }
  }
}

/** Copy arcade-tv index to /arcade/tv/ so production static hosts serve the TV app at that URL. */
function arcadeTvAliasBuildPlugin() {
  return {
    name: 'arcade-tv-alias-build',
    closeBundle() {
      const outDir = path.join(__dirname, 'dist')
      const src = path.join(outDir, 'arcade-tv', 'index.html')
      const destDir = path.join(outDir, 'arcade', 'tv')
      const dest = path.join(destDir, 'index.html')
      if (!existsSync(src)) return
      mkdirSync(destDir, { recursive: true })
      copyFileSync(src, dest)
    }
  }
}

/**
 * Play Pool mid-match killer: Vite full-reloads the browser when plain .js
 * under tenball "changes" (often phantom Windows/polling touches). That is the
 * white screen → homepage. Block those reloads entirely. Real edits to those
 * files need a manual browser refresh.
 */
function blockTenballFullReloadsPlugin() {
  const hashByFile = new Map()
  const hashText = (text) => {
    let h = 2166136261
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return h >>> 0
  }
  return {
    name: 'block-tenball-full-reloads',
    async handleHotUpdate(ctx) {
      const file = String(ctx.file || '').replace(/\\/g, '/')
      if (!file.includes('/components/tenball/') && !file.includes('/components/TenBallTutorial.')) {
        return undefined
      }
      const isUiHot =
        /\.(jsx|tsx)$/.test(file) || file.includes('.module.css') || file.endsWith('.css')
      let source = ''
      try {
        source = await ctx.read()
      } catch {
        return isUiHot ? undefined : []
      }
      const next = hashText(source)
      const prev = hashByFile.get(file)
      hashByFile.set(file, next)
      // Phantom touch: same bytes → never reload.
      if (prev !== undefined && prev === next) {
        console.log('[vite] blocked phantom Play Pool reload:', path.basename(file))
        return []
      }
      // Plain .js under tenball always forces a FULL page reload in Vite.
      // That wipes live matches — refuse it. Manual refresh picks up real edits.
      if (!isUiHot) {
        console.log('[vite] blocked Play Pool full-reload (manual refresh if you edited this):', path.basename(file))
        return []
      }
      return undefined
    }
  }
}

/** Static subapps must serve public subfolder index, not the React SPA. */
function staticSubappIndexPlugin() {
  const apps = ['arcade-kiosk-lite', 'arcade-tv', 'arcade-events', 'arcade-player', 'dues-tracker']
  const tvAliases = ['/arcade/tv', '/arcade/leaderboard-tv']
  return {
    name: 'static-subapp-index',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = (req.url || '').split('?')[0]
        for (const alias of tvAliases) {
          if (url === alias || url === alias + '/') {
            req.url = '/arcade-tv/index.html'
            break
          }
        }
        for (const app of apps) {
          if (url === `/${app}` || url === `/${app}/`) {
            req.url = `/${app}/index.html`
            break
          }
        }
        next()
      })
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  root: __dirname,
  plugins: [
    react(),
    blockTenballFullReloadsPlugin(),
    copyPdfWorkerPlugin(),
    staticSubappIndexPlugin(),
    arcadeTvAliasBuildPlugin()
  ],
  resolve: {
    alias: {
      '@shared': sharedDir,
      '@apps': appsDir,
      '@frontend': path.resolve(__dirname, 'src'),
      // Resolve these from FrontEnd node_modules when imported by root apps/ or shared/
      'stream-chat': path.resolve(__dirname, 'node_modules', 'stream-chat'),
      'stream-chat-react': path.resolve(__dirname, 'node_modules', 'stream-chat-react'),
      'prop-types': path.resolve(__dirname, 'node_modules', 'prop-types'),
      'react-icons': path.resolve(__dirname, 'node_modules', 'react-icons'),
      'react-router-dom': path.resolve(__dirname, 'node_modules', 'react-router-dom'),
      'date-fns': path.resolve(__dirname, 'node_modules', 'date-fns'),
      'react-datepicker': path.resolve(__dirname, 'node_modules', 'react-datepicker'),
      'emailjs-com': path.resolve(__dirname, 'node_modules', 'emailjs-com'),
      'pdfjs-dist': path.resolve(__dirname, 'node_modules', 'pdfjs-dist'),
      jspdf: path.resolve(__dirname, 'node_modules', 'jspdf'),
      'jspdf-autotable': path.resolve(__dirname, 'node_modules', 'jspdf-autotable'),
      xlsx: path.resolve(__dirname, 'node_modules', 'xlsx'),
      qrcode: path.resolve(__dirname, 'node_modules', 'qrcode'),
      canvas: path.resolve(__dirname, 'src', 'empty-module.js'),
      '@stripe/react-stripe-js': path.resolve(__dirname, 'node_modules', '@stripe/react-stripe-js'),
      '@stripe/stripe-js': path.resolve(__dirname, 'node_modules', '@stripe/stripe-js')
    }
  },
  server: {
    port: 5173,
    host: true,
    fs: {
      allow: [repoRoot]
    },
    // CRITICAL — Play Pool white-screen fix:
    // Something on this machine rewrites tenball/vite files about every 10 minutes.
    // Any Vite file-watch reaction (HMR or full reload) blanks the browser mid-match.
    // Disable watching entirely; restart `npm run dev` + hard-refresh to pick up edits.
    hmr: false,
    watch: null,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3080',
        changeOrigin: true
      }
    }
  },
  optimizeDeps: {
    include: ['pdfjs-dist']
  },
  build: {
    outDir: 'dist',
    // Source maps for this bundle are ~14 MB and exhaust the heap on Render's
    // build container. Opt in locally with VITE_SOURCEMAP=true.
    sourcemap: process.env.VITE_SOURCEMAP === 'true'
  }
})
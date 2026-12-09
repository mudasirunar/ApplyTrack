import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import packageJson from './package.json'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Automatically update sitemap.xml <lastmod> date on each build / deployment
function autoUpdateSitemap() {
  const updateFile = (filePath) => {
    if (fs.existsSync(filePath)) {
      const today = new Date().toISOString().split('T')[0]
      const content = fs.readFileSync(filePath, 'utf-8')
      const updated = content.replace(/<lastmod>.*?<\/lastmod>/g, `<lastmod>${today}</lastmod>`)
      fs.writeFileSync(filePath, updated, 'utf-8')
    }
  }

  return {
    name: 'auto-update-sitemap',
    buildStart() {
      updateFile(path.resolve(__dirname, 'public/sitemap.xml'))
    },
    closeBundle() {
      updateFile(path.resolve(__dirname, 'dist/sitemap.xml'))
    }
  }
}

// Dev-only middleware so `npm run dev` serves /api/extract-job locally using .env.local
function localExtractJobApi(mode) {
  return {
    name: 'local-extract-job-api',
    configureServer(server) {
      const projectRoot = server.config.root
      const env = loadEnv(mode, projectRoot, '')
      for (const key of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODEL', 'FIREBASE_PROJECT_ID', 'VITE_FIREBASE_PROJECT_ID']) {
        if (env[key] && !process.env[key]) {
          process.env[key] = env[key]
        }
      }

      server.middlewares.use('/api/extract-job', async (req, res, next) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          return next()
        }

        const chunks = []
        for await (const chunk of req) {
          chunks.push(chunk)
        }
        const rawBody = Buffer.concat(chunks).toString('utf8')

        const mockReq = {
          method: req.method,
          headers: req.headers,
          body: rawBody
        }
        const mockRes = {
          setHeader: (k, v) => res.setHeader(k, v),
          status: (code) => {
            res.statusCode = code
            return mockRes
          },
          json: (payload) => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(payload))
            return mockRes
          },
          end: (body) => {
            res.end(body)
            return mockRes
          }
        }

        try {
          const apiModuleUrl = `${pathToFileURL(path.resolve(projectRoot, 'api/extract-job.js')).href}?t=${Date.now()}`
          const { default: handler } = await import(apiModuleUrl)
          await handler(mockReq, mockRes)
        } catch (err) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Local API error' }))
        }
      })
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.VITE_DEPLOY_ENV': JSON.stringify(process.env.VERCEL_ENV || ''),
    'import.meta.env.VITE_DEPLOY_BRANCH': JSON.stringify(process.env.VERCEL_GIT_COMMIT_REF || '')
  },
  plugins: [
    react(),
    autoUpdateSitemap(),
    localExtractJobApi(mode),
    {
      name: 'html-transform-version',
      transformIndexHtml(html) {
        return html.replace(/__APP_VERSION__/g, packageJson.version)
      }
    }
  ],
  build: {
    target: 'esnext',
    cssTarget: ['chrome90', 'safari15', 'firefox90', 'edge90'],
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@firebase/firestore') || id.includes('node_modules/firebase/firestore')) {
            return 'vendor-firestore'
          }
          if (id.includes('node_modules/@firebase/auth') || id.includes('node_modules/firebase/auth')) {
            return 'vendor-auth'
          }
          if (id.includes('node_modules/@firebase/') || id.includes('node_modules/firebase/')) {
            return 'vendor-firebase-core'
          }
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react'
          }
        }
      }
    }
  },
  server: {
    host: true,
    allowedHosts: 'all'
  }
}))

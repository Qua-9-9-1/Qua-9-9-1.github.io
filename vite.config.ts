import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { buildThemeBootData } from './src/data/themeOptions';
import {
  fetchGitHubProjects,
  formatPortfolioProjects,
  PROJECTS_SNAPSHOT_PATH,
  type ProjectsSnapshot,
} from './src/services/github';
import type { Project } from './src/types/project';

// Injects the default theme + precomputed (contrast-checked) colours into the inline
// boot script of index.html, so themeOptions.ts stays the single source.
function themeBootPlugin(): Plugin {
  return {
    name: 'theme-boot-data',
    transformIndexHtml(html) {
      return html.replace(
        '/*__THEME_BOOT_DATA__*/ null',
        JSON.stringify(buildThemeBootData())
      );
    },
  };
}

// Snapshot of the GitHub projects, fetched once at build time and served as a
// static file: visitors no longer call the GitHub API (rate limit, latency,
// outages). In CI the job's GITHUB_TOKEN raises the API limit; a failure only
// warns, and the site then falls back to the live API.
/** HEAD check; null when the network itself fails (keep the URL then). */
async function exists(url: string): Promise<boolean | null> {
  try {
    return (await fetch(url, { method: 'HEAD' })).ok;
  } catch {
    return null;
  }
}

/**
 * Keeps only the cover files that really exist in each repo, so visitors
 * don't walk a chain of 404s (cover.avif -> .webp -> .png) on every card.
 */
async function resolveCovers(projects: Project[]): Promise<Project[]> {
  return Promise.all(
    projects.map(async (project) => {
      const urls = project.imageUrls ?? [];
      if (!urls.some((u) => u.startsWith('http'))) return project;
      const checks = await Promise.all(
        urls.map((u) => (u.startsWith('http') ? exists(u) : true))
      );
      return {
        ...project,
        imageUrls: urls.filter((_, i) => checks[i] !== false),
      };
    })
  );
}

async function buildProjectsSnapshot(): Promise<string> {
  const projects = await resolveCovers(
    formatPortfolioProjects(
      await fetchGitHubProjects({ token: process.env.GITHUB_TOKEN })
    )
  );
  const snapshot: ProjectsSnapshot = {
    generatedAt: new Date().toISOString(),
    projects,
  };
  return JSON.stringify(snapshot);
}

function projectsSnapshotPlugin(): Plugin {
  let devCache: Promise<string> | null = null;
  return {
    name: 'github-projects-snapshot',
    async generateBundle() {
      try {
        const source = await buildProjectsSnapshot();
        this.emitFile({
          type: 'asset',
          fileName: PROJECTS_SNAPSHOT_PATH,
          source,
        });
        const count = (JSON.parse(source) as ProjectsSnapshot).projects.length;
        this.info(`projects snapshot: ${count} projects`);
      } catch (err) {
        this.warn(
          `projects snapshot skipped (live API fallback): ${String(err)}`
        );
      }
    },
    configureServer(server) {
      // Same file in dev, fetched once per dev server.
      server.middlewares.use(`/${PROJECTS_SNAPSHOT_PATH}`, (_req, res) => {
        devCache ??= buildProjectsSnapshot();
        devCache.then(
          (json) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(json);
          },
          () => {
            devCache = null;
            res.statusCode = 502;
            res.end();
          }
        );
      });
    },
  };
}

// Long-lived vendor chunks: they change far less often than app code, so
// returning visitors keep them in cache across deployments.
function manualChunks(id: string) {
  // Small helpers shared by the entry and the 3D code must stay in an eager
  // chunk, otherwise Rollup hoists them into the 3D/physics chunks and the
  // entry ends up preloading ~3 MB of JS it does not need.
  if (
    id.includes('preload-helper') ||
    id.includes('commonjsHelpers') ||
    id.includes('use-sync-external-store')
  )
    return 'vendor-react';
  if (!id.includes('node_modules')) return;
  if (id.includes('@dimforge') || id.includes('@react-three/rapier'))
    return 'vendor-physics';
  if (
    id.includes('/three/') ||
    id.includes('\\three\\') ||
    id.includes('three-stdlib') ||
    id.includes('@react-three') ||
    id.includes('troika') ||
    id.includes('meshoptimizer') ||
    id.includes('three-mesh-bvh')
  )
    return 'vendor-three';
  if (
    /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(
      id
    )
  )
    return 'vendor-react';
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), themeBootPlugin(), projectsSnapshotPlugin()],
  base: '/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    reportCompressedSize: true,
    rollupOptions: {
      output: { manualChunks },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});

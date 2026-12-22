import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Project } from '../types/project';
import {
  fetchGitHubProjects,
  formatPortfolioProjects,
  PROJECTS_SNAPSHOT_PATH,
  type ProjectsSnapshot,
} from '../services/github';
import { ExternalProject } from '../data/externalProjects';

/** Former localStorage cache (live API era): removed on load. */
const LEGACY_CACHE_KEY = 'portfolio-github-projects';

type ProjectsContextValue = {
  projects: Project[];
  loading: boolean;
  error: string | null;
};

const ProjectsContext = createContext<ProjectsContextValue | undefined>(
  undefined
);

/**
 * Projects come from a static snapshot generated at build time (no GitHub
 * API call from the visitor: instant, no 60 req/h limit, works when the API
 * is down). The live API is only a fallback when the snapshot is missing.
 */
async function fetchProjects(): Promise<Project[]> {
  try {
    const res = await fetch(
      `${import.meta.env.BASE_URL}${PROJECTS_SNAPSHOT_PATH}`
    );
    if (res.ok) {
      const snapshot = (await res.json()) as ProjectsSnapshot;
      if (Array.isArray(snapshot.projects)) return snapshot.projects;
    }
  } catch {
    /* fall back to the live API */
  }
  return formatPortfolioProjects(await fetchGitHubProjects());
}

// Started at module evaluation so the request runs in parallel with the first
// render (and is usually done before the user opens /projects).
let projectsPromise: Promise<Project[]> | null = null;
function loadProjects(): Promise<Project[]> {
  if (!projectsPromise) {
    projectsPromise = fetchProjects();
    // Avoid an "unhandled rejection" before a consumer attaches.
    projectsPromise.catch(() => {});
  }
  return projectsPromise;
}
if (typeof window !== 'undefined' && typeof fetch === 'function') {
  loadProjects();
  try {
    localStorage.removeItem(LEGACY_CACHE_KEY);
  } catch {
    /* ignore */
  }
}

export function ProjectsProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadProjects()
      .then((data) => {
        if (active) setProjects([...ExternalProject, ...data]);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        setError('Impossible to load projects from GitHub.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({ projects, loading, error }),
    [projects, loading, error]
  );
  return (
    <ProjectsContext.Provider value={value}>
      {children}
    </ProjectsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProjectsContext() {
  return useContext(ProjectsContext);
}

import type { Project, ProjectStatus } from '../types/project';

const USERNAME = 'Qua-9-9-1';

interface ExtraRepo {
  fullName: string;
  status?: ProjectStatus;
  description?: string;
  /** Replaces the repo topics (categories of the projects filter). */
  topics?: string[];
  /** Local images (public/) used instead of the repo's cover.* files. */
  imageUrls?: string[];
}

const EXTRA_REPOS: ExtraRepo[] = [
  {
    fullName: 'R-PalaceOnDanse/Cloud-Native-DevOps',
    status: 'completed',
    // High-level, DevOps and Web categories.
    topics: [
      'typescript',
      'terraform',
      'kubernetes',
      'helm',
      'gcp',
      'github-actions',
      'firebase',
      'vite',
    ],
    imageUrls: ['./projects/cloud-native-devops.webp'],
  },
];

const META_TOPICS = [
  'portfolio',
  'completed',
  'wip',
  'archived',
  'stopped',
  'unknown',
];

interface GitHubRepo {
  id: number;
  name: string;
  description: string;
  html_url: string;
  homepage?: string | null;
  homepage_url?: string;
  topics: string[];
  updated_at: string;
  default_branch: string;
  owner?: { login: string };
}

const toProject = (repo: GitHubRepo): Project => {
  const topics = repo.topics ?? [];
  let status: ProjectStatus = 'unknown';
  if (topics.includes('completed')) {
    status = 'completed';
  } else if (topics.includes('archived')) {
    status = 'archived';
  } else if (topics.includes('wip')) {
    status = 'wip';
  } else if (topics.includes('stopped')) {
    status = 'stopped';
  }

  const owner = repo.owner?.login ?? USERNAME;
  const baseUrl = `https://raw.githubusercontent.com/${owner}/${repo.name}/${repo.default_branch}`;
  const imageUrls = [
    `${baseUrl}/cover.avif`,
    `${baseUrl}/cover.webp`,
    `${baseUrl}/cover.png`,
  ];

  return {
    id: repo.id,
    name: repo.name.replace(/_/g, ' '),
    description: repo.description,
    url: repo.html_url,
    // The REST API field is `homepage`.
    homepageUrl: repo.homepage || repo.homepage_url || undefined,
    topics: topics.filter((t) => !META_TOPICS.includes(t)),
    status,
    imageUrls,
  };
};

/** Fetches the explicitly listed external repos; a failing one is skipped, not fatal. */
const fetchExtraRepos = async (): Promise<Project[]> => {
  const results = await Promise.allSettled(
    EXTRA_REPOS.map(
      async ({ fullName, status, description, topics, imageUrls }) => {
        const res = await fetch(`https://api.github.com/repos/${fullName}`);
        if (!res.ok) throw new Error(`Error fetching ${fullName}`);
        const project = toProject((await res.json()) as GitHubRepo);
        return {
          ...project,
          ...(status && { status }),
          ...(description && { description }),
          ...(topics && { topics }),
          ...(imageUrls && { imageUrls }),
        };
      }
    )
  );
  return results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
};

export const fetchGitHubProjects = async (): Promise<Project[]> => {
  const [response, extraRepos] = await Promise.all([
    fetch(
      `https://api.github.com/users/${USERNAME}/repos?sort=updated&per_page=100`
    ),
    fetchExtraRepos(),
  ]);

  if (!response.ok) {
    throw new Error('Error fetching GitHub repositories');
  }

  const data: GitHubRepo[] = await response.json();
  const ownRepos = data.filter((repo) => repo.topics?.includes('portfolio'));

  const seen = new Set<number | undefined>();
  return [...ownRepos.map(toProject), ...extraRepos]
    .filter((p) => !seen.has(p.id) && seen.add(p.id))
    .sort((b, a) => (a.id ?? 0) - (b.id ?? 0));
};

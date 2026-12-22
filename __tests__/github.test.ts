import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchGitHubProjects } from '../src/services/github';
import { TOPIC_TO_CATEGORY } from '../src/data/topicCategories';

global.fetch = vi.fn();

describe('Service : fetchGitHubProjects', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('must filter and format correctly GitHub repos', async () => {
    const mockGitHubData = [
      {
        id: 1,
        name: 'Mon_Projet',
        description: 'Description test',
        html_url: 'https://github.com/Qua-9-9-1/Mon_Projet',
        homepage_url: '',
        topics: ['portfolio', 'completed', 'react'],
        default_branch: 'main',
      },
      {
        id: 2,
        name: 'Projet_Ignoré',
        topics: ['react'],
      },
    ];

    (fetch as vi.Mock).mockImplementation(async (url: string) =>
      url.includes('/users/')
        ? { ok: true, json: async () => mockGitHubData }
        : { ok: false }
    );

    const projects = await fetchGitHubProjects();

    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe('Mon Projet');
    expect(projects[0].status).toBe('completed');
    expect(projects[0].topics).toEqual(['react']);
  });

  it('doit lever une erreur si la requête échoue', async () => {
    (fetch as vi.Mock).mockResolvedValue({
      ok: false,
    });

    await expect(fetchGitHubProjects()).rejects.toThrow(
      'Error fetching GitHub repositories'
    );
  });

  it('includes external repos from organisations and local overloads', async () => {
    const orgRepo = {
      id: 99,
      name: 'Cloud-Native-DevOps',
      description: null,
      html_url: 'https://github.com/R-PalaceOnDanse/Cloud-Native-DevOps',
      homepage: null,
      topics: ['wip', 'devops'],
      default_branch: 'main',
      owner: { login: 'R-PalaceOnDanse' },
    };

    (fetch as vi.Mock).mockImplementation(async (url: string) =>
      url.includes('/users/')
        ? { ok: true, json: async () => [] }
        : { ok: true, json: async () => orgRepo }
    );

    const projects = await fetchGitHubProjects();

    expect(projects).toHaveLength(1);
    // Status overridden locally (completed), not taken from the repo's `wip` topic.
    expect(projects[0].status).toBe('completed');
    // Topics and cover image overridden locally too (the org repo is not
    // modified): high-level, DevOps and web categories, image in public/.
    const categories = new Set(
      projects[0].topics.map((t) => TOPIC_TO_CATEGORY[t])
    );
    expect(categories).toEqual(new Set(['highlevel', 'devops', 'web']));
    expect(projects[0].imageUrls).toEqual([
      './projects/cloud-native-devops.webp',
    ]);
  });
});

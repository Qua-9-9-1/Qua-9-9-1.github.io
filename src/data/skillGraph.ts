import { skills } from './skillsList';

/** Domain bubbles of the skills graph (key = key in `skills`). */
export const SKILL_DOMAINS = [
  { key: 'Programming', label: 'programming', color: '#3e7bfa' },
  { key: 'Web', label: 'web', color: '#f5a524' },
  { key: 'DevOps', label: 'devops', color: '#12a594' },
  { key: 'Tools', label: 'tools', color: '#8e4ec6' },
  {
    key: 'Hardware_And_Graphics',
    label: 'hardware_and_graphics',
    color: '#30a46c',
  },
] as const;

export type SkillDomainKey = (typeof SKILL_DOMAINS)[number]['key'];

/**
 * Real relationships between technologies (used together / built on / same
 * family). Names must match `skillsList.ts`; unknown names are dropped.
 */
const RAW_LINKS: [string, string][] = [
  // TypeScript ecosystem
  ['TypeScript', 'React'],
  ['TypeScript', 'Vue.js'],
  ['TypeScript', 'NestJS'],
  ['TypeScript', 'Node.js'],
  ['TypeScript', 'Electron'],
  ['TypeScript', 'Prisma'],
  ['TypeScript', 'Vitest'],
  ['TypeScript', 'Three.js'],
  ['TypeScript', 'Tone.js'],
  ['Node.js', 'NestJS'],
  ['Node.js', 'Electron'],
  ['NestJS', 'Prisma'],
  ['NestJS', 'Postman'],
  ['React', 'Tailwind CSS'],
  ['Vue.js', 'Tailwind CSS'],
  ['Prisma', 'PostgreSQL'],
  ['Supabase', 'PostgreSQL'],
  // .NET
  ['C#', '.NET'],
  ['.NET', 'Blazor'],
  ['C#', 'Godot'],
  // C / C++
  ['C++', 'Cmake'],
  ['C++', 'SDL2'],
  ['C++', 'OpenGL'],
  ['C++', 'OpenCV'],
  ['C++', 'Arduino'],
  ['SDL2', 'OpenGL'],
  ['Three.js', 'OpenGL'],
  ['Godot', 'OpenGL'],
  ['SHADERed', 'OpenGL'],
  ['PICO-8', 'Lua'],
  ['PICO-8', 'Godot'],
  ['Orca', 'Git'],
  // Python
  ['Python', 'OpenCV'],
  ['Python', 'Raspberry Pi'],
  ['Python', 'Ansible'],
  // Boards
  ['Arduino', 'Raspberry Pi'],
  ['ARM', 'Raspberry Pi'],
  ['C++', 'ARM'],
  ['Assembly', 'ARM'],
  ['Assembly', 'C++'],
  ['C', 'C++'],
  ['C', 'Assembly'],
  // Infra
  ['Docker', 'Kubernetes'],
  ['Docker', 'Traefik'],
  ['Traefik', 'Kubernetes'],
  ['Docker', 'Nginx'],
  ['Proxmox', 'VMware'],
  ['Ansible', 'Proxmox'],
  ['Terraform', 'GCP'],
  ['Terraform', 'Ansible'],
  ['Kubernetes', 'GCP'],
  ['Arch Linux', 'KDE'],
  ['Arch Linux', 'Vim'],
  ['Arch Linux', 'WSL'],
  // Git & IDEs
  ['Git', 'GitHub'],
  ['Git', 'GitLab'],
  ['Git', 'Husky'],
  ['IntelliJ IDEA', 'PHPStorm'],
  ['Zed', 'VSCode'],
  ['Zed', 'Vim'],
];

const known = new Set(
  Object.values(skills).flatMap((l) => l.map((s) => s.name))
);
export const SKILL_LINKS = RAW_LINKS.filter(
  ([a, b]) => known.has(a) && known.has(b)
);

/** Profile filters of the skills graph ('all' shows everything). */
export type SkillProfile = 'all' | 'web' | 'devops' | 'embedded';

/**
 * Technologies kept in the graph for each profile. Names must match
 * `skillsList.ts` (checked by the unit tests).
 */
export const SKILL_PROFILES: Record<Exclude<SkillProfile, 'all'>, string[]> = {
  web: [
    'TypeScript',
    'C#',
    'Ruby',
    'Electron',
    'NestJS',
    'Node.js',
    'React',
    'Tailwind CSS',
    'Vue.js',
    'Blazor',
    'PostgreSQL',
    'Prisma',
    '.NET',
    'Vitest',
    'Supabase',
    'Docker',
    'Nginx',
    'Git',
    'GitHub',
    'GitLab',
    'Husky',
    'Postman',
    'PHPStorm',
    'VSCode',
    'Zed',
    'Three.js',
    'Tone.js',
  ],
  devops: [
    'Ansible',
    'BIND9',
    'Docker',
    'Kubernetes',
    'Proxmox',
    'Traefik',
    'Nginx',
    'VMware',
    'Arch Linux',
    'Terraform',
    'GCP',
    'Python',
    'Git',
    'GitHub',
    'GitLab',
    'Vim',
    'WinSCP',
    'WSL',
    'Raspberry Pi',
  ],
  embedded: [
    'C',
    'C++',
    'Assembly',
    'Rust',
    'Python',
    'Arduino',
    'Raspberry Pi',
    'ARM',
    'OpenCV',
    'Cmake',
    'Git',
    'Vim',
    'VSCode',
    'Arch Linux',
  ],
};

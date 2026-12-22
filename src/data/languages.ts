/** Programming languages shown as small icons on the project cards (keyed by GitHub topic). */
export interface LanguageIcon {
  label: string;
  src: string;
  /** Dark monochrome logo: inverted in dark mode. */
  negative?: boolean;
}

const ASM: LanguageIcon = { label: 'Assembly', src: 'techs/assembly.svg' };
const PYTHON: LanguageIcon = { label: 'Python', src: 'techs/python.webp' };

export const LANGUAGE_ICONS: Record<string, LanguageIcon> = {
  c: { label: 'C', src: 'techs/c.svg' },
  cpp: { label: 'C++', src: 'techs/cpp.webp' },
  rust: { label: 'Rust', src: 'techs/rust.webp', negative: true },
  assembly: ASM,
  'arm-assembly': ASM,
  python: PYTHON,
  pyhton: PYTHON, // typo used as a topic on one repo
  typescript: { label: 'TypeScript', src: 'techs/typescript.webp' },
  lua: { label: 'Lua', src: 'techs/lua.webp' },
  ruby: { label: 'Ruby', src: 'techs/ruby.svg' },
  haskell: { label: 'Haskell', src: 'techs/haskell.webp' },
  csharp: { label: 'C#', src: 'techs/csharp.webp' },
};

/** Languages of a project, without duplicates (topic aliases share an icon). */
export const getProjectLanguages = (topics: string[]): LanguageIcon[] => [
  ...new Set(topics.map((t) => LANGUAGE_ICONS[t]).filter(Boolean)),
];

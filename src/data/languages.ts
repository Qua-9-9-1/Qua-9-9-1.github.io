/** Programming languages shown as small icons on the project cards (keyed by GitHub topic). */
export interface LanguageIcon {
  label: string;
  src: string;
  /** Dark monochrome logo: inverted in dark mode. */
  negative?: boolean;
}

const ASM: LanguageIcon = { label: 'Assembly', src: 'techs/assembly.svg' };
const PYTHON: LanguageIcon = { label: 'Python', src: 'techs/python.svg' };

export const LANGUAGE_ICONS: Record<string, LanguageIcon> = {
  c: { label: 'C', src: 'techs/c.svg' },
  cpp: { label: 'C++', src: 'techs/cpp.svg' },
  rust: { label: 'Rust', src: 'techs/rust.svg', negative: true },
  assembly: ASM,
  'arm-assembly': ASM,
  python: PYTHON,
  pyhton: PYTHON, // typo used as a topic on one repo
  typescript: { label: 'TypeScript', src: 'techs/typescript.svg' },
  lua: { label: 'Lua', src: 'techs/lua.svg' },
  ruby: { label: 'Ruby', src: 'techs/ruby.svg' },
  haskell: { label: 'Haskell', src: 'techs/haskell.svg' },
  csharp: { label: 'C#', src: 'techs/csharp.svg' },
};

/** Languages of a project, without duplicates (topic aliases share an icon). */
export const getProjectLanguages = (topics: string[]): LanguageIcon[] => [
  ...new Set(topics.map((t) => LANGUAGE_ICONS[t]).filter(Boolean)),
];

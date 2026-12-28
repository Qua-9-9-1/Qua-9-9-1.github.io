const TECH_EXCEPTIONS: Record<string, string> = {
  'C++': 'cpp',
  'C#': 'csharp',
  '.NET': 'dotnet',
  'IntelliJ IDEA': 'intellij',
};

// Logos kept as .webp: no SVG source in Devicon / Simple Icons, or that
// version of the logo (VMware Workstation, Traefik gopher) isn't available.
const WEBP_ONLY = new Set([
  'bind9',
  'husky',
  'shadered',
  'tonejs',
  'traefik',
  'vmware',
  'winscp',
  'wsl',
]);

export const getTechImage = (name: string): string => {
  const file =
    TECH_EXCEPTIONS[name] ??
    name.toLowerCase().replace(/\s+/g, '-').replace(/\./g, '');
  return `techs/${file}.${WEBP_ONLY.has(file) ? 'webp' : 'svg'}`;
};

export interface Config {
  website_status: string;
  github_user: string;
  username: string;
  pro_title: { fr: string; en: string };
  work: {
    status: string;
    from: string;
    to: string;
    details: { fr: string; en: string };
  };
  description: { fr: string; en: string };
}

export const loadingConfig: Config = {
  website_status: 'available',
  // Known up-front so the avatar can start loading before the config arrives.
  github_user: 'Qua-9-9-1',
  username: 'Quentin',
  pro_title: { fr: 'Chargement...', en: 'Loading...' },
  work: { status: 'Loading...', from: '', to: '', details: { fr: '', en: '' } },
  description: {
    fr: 'Chargement...',
    en: 'Loading...',
  },
};

export const fallbackConfig: Config = {
  website_status: 'available',
  github_user: 'Qua-9-9-1',
  username: 'Quentin',
  pro_title: { fr: 'Développeur', en: 'Developer' },
  work: { status: 'available', from: '', to: '', details: { fr: '', en: '' } },
  description: {
    fr: 'Le chargement de la configuration a échoué.',
    en: 'Failed to load configuration.',
  },
};

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {};
const str = (v: unknown, fallback: string) =>
  typeof v === 'string' ? v : fallback;
/** Status keys are compared in lower case (`Available` typed in the gist). */
const key = (v: unknown, fallback: string) =>
  str(v, fallback).trim().toLowerCase() || fallback;
const i18n = (v: unknown, fallback: { fr: string; en: string }) => {
  const o = obj(v);
  return { fr: str(o.fr, fallback.fr), en: str(o.en, fallback.en) };
};

/**
 * The remote config (gist) and its localStorage copy are hand-edited / may be
 * from an older format: keep only well-typed fields and fill the rest from
 * `base`, so a typo in the gist can't crash the pages that read it.
 */
export function normalizeConfig(raw: unknown, base = fallbackConfig): Config {
  const c = obj(raw);
  const work = obj(c.work);
  return {
    website_status: key(c.website_status, base.website_status),
    github_user: str(c.github_user, base.github_user) || base.github_user,
    username: str(c.username, base.username),
    pro_title: i18n(c.pro_title, base.pro_title),
    work: {
      status: key(work.status, base.work.status),
      from: str(work.from, base.work.from),
      to: str(work.to, base.work.to),
      details: i18n(work.details, base.work.details),
    },
    description: i18n(c.description, base.description),
  };
}

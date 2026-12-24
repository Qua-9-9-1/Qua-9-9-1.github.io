import { home_fr } from './pages/home/fr';
import { layout_fr } from './layout/fr';
import { theme_fr } from './theme/fr';
import { projects_fr } from './pages/projects/fr';
import { contact_fr } from './pages/contact/fr';
import { no_content_fr } from './pages/noContent/fr';

export const fr = {
  lang: 'fr',
  home: home_fr,
  layout: layout_fr,
  theme: theme_fr,
  loading: 'Chargement...',
  projects: projects_fr,
  contact: contact_fr,
  no_content: no_content_fr,
  error_page: {
    title: "Oups, quelque chose s'est mal passé",
    description:
      "Cette page n'a pas pu s'afficher. Recharger la page règle le problème la plupart du temps.",
    reload: 'Recharger la page',
  },
};

export type Translations = typeof fr;

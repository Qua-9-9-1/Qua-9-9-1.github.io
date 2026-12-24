import type { Translations } from './fr';
import { home_en } from './pages/home/en';
import { layout_en } from './layout/en';
import { theme_en } from './theme/en';
import { projects_en } from './pages/projects/en';
import { contact_en } from './pages/contact/en';
import { no_content_en } from './pages/noContent/en';

export const en: Translations = {
  lang: 'en',
  home: home_en,
  layout: layout_en,
  theme: theme_en,
  loading: 'Loading...',
  projects: projects_en,
  contact: contact_en,
  no_content: no_content_en,
  error_page: {
    title: 'Oops, something went wrong',
    description:
      'This page could not be displayed. Reloading the page usually fixes it.',
    reload: 'Reload the page',
  },
};

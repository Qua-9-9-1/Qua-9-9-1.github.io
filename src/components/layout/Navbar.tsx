import { lazy, Suspense, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { Menu, Moon, Palette, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useRemoteConfig } from '../../hooks/useRemoteConfig';
import SmartLink from '../ui/smartLink';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

// Loaded on demand: the theme dialog (Radix dialog) on first open, the burger
// menu (Radix menubar) only on mobile.
const loadThemeModal = () => import('./ThemeModal');
const ThemeModal = lazy(loadThemeModal);
const MobileMenu = lazy(() => import('./MobileMenu'));

const burgerPlaceholder = (
  <span
    aria-hidden="true"
    className="inline-flex size-9 items-center justify-center rounded-full border bg-background shadow-sm"
  >
    <Menu className="size-4" />
  </span>
);

export default function Navbar() {
  const { t, language, setLanguage } = useLanguage();
  const { config, loading } = useRemoteConfig();
  const { theme, setMode } = useTheme();
  const isDark = theme.mode === 'dark';
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [themeModalMounted, setThemeModalMounted] = useState(false);
  const openThemeModal = () => {
    setThemeModalMounted(true);
    setIsThemeModalOpen(true);
  };
  const isMobile = useIsMobile();
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path;

  const toggleLanguage = () => {
    setLanguage(language === 'fr' ? 'en' : 'fr');
  };

  const links = [
    { to: '/', label: t.layout.navbar.home },
    { to: '/projects', label: t.layout.navbar.projects },
    { to: '/contact', label: t.layout.navbar.contact },
  ];

  return (
    <>
      <nav className="sticky top-0 z-10 bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/85">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <SmartLink
            to="/"
            className="flex items-center gap-2.5 rounded-lg select-none"
            aria-label={t.layout.navbar.home}
          >
            <Avatar className="rounded-lg ring-2 ring-primary/30">
              <AvatarImage
                src={`https://github.com/${config.github_user}.png?size=320`}
                alt=""
                fetchPriority="high"
                loading="eager"
              />
              <AvatarFallback className="rounded-lg">Q</AvatarFallback>
            </Avatar>
            <span
              className={cn(
                'text-lg font-bold tracking-tight text-gradient-brand',
                loading && 'animate-pulse'
              )}
            >
              {config.github_user}
            </span>
          </SmartLink>

          {!isMobile && (
            <div className="flex-1 flex justify-center select-none">
              <div className="flex items-center gap-1 rounded-full border bg-card p-1 shadow-sm">
                {links.map((link) => (
                  <SmartLink
                    key={link.to}
                    to={link.to}
                    aria-current={isActive(link.to) ? 'page' : undefined}
                    className={cn(
                      'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                      isActive(link.to)
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                  >
                    {link.label}
                  </SmartLink>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size={isMobile ? 'icon' : 'default'}
              className="rounded-full"
              onClick={openThemeModal}
              onPointerEnter={loadThemeModal}
              onFocus={loadThemeModal}
              aria-label={t.layout.navbar.theme}
            >
              <Palette className="text-primary" />
              {!isMobile && t.layout.navbar.theme}
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="rounded-full"
              onClick={() => setMode(isDark ? 'light' : 'dark')}
              aria-label={
                isDark ? t.layout.navbar.toLight : t.layout.navbar.toDark
              }
              title={isDark ? t.layout.navbar.toLight : t.layout.navbar.toDark}
            >
              {isDark ? (
                <Sun className="text-primary" />
              ) : (
                <Moon className="text-primary" />
              )}
            </Button>
            <Button
              variant="outline"
              size={isMobile ? 'icon' : 'default'}
              className="rounded-full"
              onClick={toggleLanguage}
              aria-label={
                language === 'fr' ? 'Switch to English' : 'Passer en français'
              }
              title={language === 'fr' ? 'English' : 'Français'}
            >
              <img
                className="size-5 rounded-full"
                src={language === 'fr' ? '/lang/fr.webp' : '/lang/en.webp'}
                alt=""
                width={20}
                height={20}
              />
              {!isMobile && (
                <span className="font-semibold uppercase">{language}</span>
              )}
            </Button>

            {isMobile && (
              <Suspense fallback={burgerPlaceholder}>
                <MobileMenu links={links} activePath={location.pathname} />
              </Suspense>
            )}
          </div>
        </div>
        {/* Thin brand-coloured line under the bar */}
        <div
          aria-hidden="true"
          className="h-0.5 bg-gradient-to-r from-brand via-brand-3 to-brand opacity-70"
        />
      </nav>
      {themeModalMounted && (
        <Suspense fallback={null}>
          <ThemeModal
            isOpen={isThemeModalOpen}
            onClose={() => setIsThemeModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}

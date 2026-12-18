import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { ThemeMode, BgColorName, ColorDuo } from '../data/themeOptions';
import {
  BG_OPTIONS,
  DEFAULT_THEME,
  DUOS,
  PRESETS,
  getThemeVars,
} from '../data/themeOptions';

interface ThemeState {
  mode: ThemeMode;
  bg: BgColorName;
  duo: ColorDuo;
}

interface ThemeContextType {
  theme: ThemeState;
  /** true while the visitor hasn't picked anything: default theme, OS brightness */
  isDefault: boolean;
  setMode: (mode: ThemeMode) => void;
  setBg: (bg: BgColorName) => void;
  setDuo: (duoId: string) => void;
  applyPreset: (presetName: string) => void;
  /** Forget the visitor's choice and go back to the default theme. */
  resetToDefault: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Keep this key in sync with the boot script in index.html.
/** Explicit visitor choice (persists across visits). */
const CHOICE_KEY = 'portfolio-theme-choice';
/** Obsolete keys (old automatic saves / random theme of the visit). */
const LEGACY_LOCAL_KEY = 'portfolio-theme-params';
const LEGACY_SESSION_KEY = 'portfolio-theme-session';

type StoredTheme = { mode: ThemeMode; bg: BgColorName; duoId: string };

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Light/dark preference of the visitor's OS / browser. */
const systemMode = (): ThemeMode =>
  typeof window !== 'undefined' && window.matchMedia?.(DARK_QUERY).matches
    ? 'dark'
    : 'light';

function toState(stored: Partial<StoredTheme> | null): ThemeState | null {
  if (!stored) return null;
  const duo = DUOS.find((d) => d.id === stored.duoId);
  const bgOk = BG_OPTIONS.some((o) => o.value === stored.bg);
  if (!duo || !bgOk || (stored.mode !== 'dark' && stored.mode !== 'light'))
    return null;
  return { mode: stored.mode, bg: stored.bg as BgColorName, duo };
}

function read(storage: Storage | undefined, key: string): ThemeState | null {
  try {
    const raw = storage?.getItem(key);
    return raw ? toState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function write(storage: Storage | undefined, key: string, theme: ThemeState) {
  try {
    const value: StoredTheme = {
      mode: theme.mode,
      bg: theme.bg,
      duoId: theme.duo.id,
    };
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode…) */
  }
}

function defaultTheme(mode: ThemeMode): ThemeState {
  return toState({ mode, ...DEFAULT_THEME })!;
}

const safeLocal = () =>
  typeof localStorage !== 'undefined' ? localStorage : undefined;

function readInitial(): { theme: ThemeState; isDefault: boolean } {
  // Same logic as the boot script in index.html (which runs before React).
  const choice = read(safeLocal(), CHOICE_KEY);
  if (choice) return { theme: choice, isDefault: false };
  return { theme: defaultTheme(systemMode()), isDefault: true };
}

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [initial] = useState(readInitial);
  const [theme, setTheme] = useState<ThemeState>(initial.theme);
  const [isDefault, setIsDefault] = useState(initial.isDefault);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme.mode);
    root.setAttribute('data-bg', theme.bg);
    root.classList.toggle('dark', theme.mode === 'dark');
    root.style.colorScheme = theme.mode;
    for (const [k, v] of Object.entries(getThemeVars(theme.duo, theme.mode)))
      root.style.setProperty(k, v);

    try {
      localStorage.removeItem(LEGACY_LOCAL_KEY);
      sessionStorage.removeItem(LEGACY_SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, [theme]);

  // Explicit visitor choices are remembered for the next visits.
  const choose = useCallback((update: (prev: ThemeState) => ThemeState) => {
    setTheme((prev) => {
      const next = update(prev);
      write(safeLocal(), CHOICE_KEY, next);
      return next;
    });
    setIsDefault(false);
  }, []);

  const setMode = useCallback(
    (mode: ThemeMode) => choose((prev) => ({ ...prev, mode })),
    [choose]
  );
  const setBg = useCallback(
    (bg: BgColorName) => choose((prev) => ({ ...prev, bg })),
    [choose]
  );
  const setDuo = useCallback(
    (duoId: string) => {
      const selectedDuo = DUOS.find((d) => d.id === duoId);
      if (selectedDuo) choose((prev) => ({ ...prev, duo: selectedDuo }));
    },
    [choose]
  );
  const applyPreset = useCallback(
    (preset: string) => {
      const next = toState(PRESETS.find((p) => p.id === preset) ?? null);
      if (next) choose(() => next);
    },
    [choose]
  );

  const resetToDefault = useCallback(() => {
    try {
      localStorage.removeItem(CHOICE_KEY);
    } catch {
      /* ignore */
    }
    setTheme(defaultTheme(systemMode()));
    setIsDefault(true);
  }, []);

  // While on the default theme, follow live OS light/dark switches.
  useEffect(() => {
    if (!isDefault) return;
    const mq = window.matchMedia?.(DARK_QUERY);
    if (!mq) return;
    const onChange = () => setTheme(defaultTheme(systemMode()));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [isDefault]);

  const value = useMemo(
    () => ({
      theme,
      isDefault,
      setMode,
      setBg,
      setDuo,
      applyPreset,
      resetToDefault,
    }),
    [theme, isDefault, setMode, setBg, setDuo, applyPreset, resetToDefault]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};

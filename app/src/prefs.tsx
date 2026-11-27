import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { dictionaries, type Lang, type MessageKey } from './i18n';

export type Theme = 'light' | 'dark';

interface Prefs {
  lang: Lang;
  theme: Theme;
  setLang: (lang: Lang) => void;
  toggleTheme: () => void;
}

const PrefsContext = createContext<Prefs | null>(null);

function stored<T extends string>(key: string, allowed: readonly T[]): T | undefined {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : undefined;
  } catch {
    return undefined;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: keep the choice for this visit only
  }
}

const initialLang = (): Lang =>
  stored('crossline-lang', ['en', 'tr'] as const) ?? (navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en');
const initialTheme = (): Theme =>
  stored('crossline-theme', ['light', 'dark'] as const)
  ?? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    remember('crossline-lang', next);
  }, []);
  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === 'light' ? 'dark' : 'light';
      remember('crossline-theme', next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ lang, theme, setLang, toggleTheme }), [lang, theme, setLang, toggleTheme]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const prefs = useContext(PrefsContext);
  if (!prefs) throw new Error('usePrefs outside PrefsProvider');
  return prefs;
}

/** `t('key')` or `t('key', { n: 3 })` — `{n}` placeholders are replaced. */
export function useT() {
  const { lang } = usePrefs();
  return useCallback((key: MessageKey, vars?: Record<string, string | number>) => {
    let text: string = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
    if (vars) for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value));
    return text;
  }, [lang]);
}

export function PrefControls() {
  const { lang, theme, setLang, toggleTheme } = usePrefs();
  const t = useT();
  return (
    <div className="prefs">
      <div className="lang-switch" role="group" aria-label={t('prefs.language')}>
        {(['en', 'tr'] as const).map((code) => (
          <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>{code.toUpperCase()}</button>
        ))}
      </div>
      <button type="button" className="icon-btn" onClick={toggleTheme}
        aria-label={theme === 'light' ? t('prefs.dark') : t('prefs.light')} title={theme === 'light' ? t('prefs.dark') : t('prefs.light')}>
        {theme === 'light' ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        )}
      </button>
    </div>
  );
}

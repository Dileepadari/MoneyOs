import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

/**
 * Light or dark, and the colour of the cover.
 *
 * The cover is the patterned band at the top of every page. Both choices are
 * per device and kept in localStorage. The colours themselves are in
 * `money.css`, under `[data-cover]`; see DEVDOC "Theming".
 *
 * @module theming
 */

type Mode = 'light' | 'dark';

export const COVERS = [
  { id: 'marigold', label: 'Marigold', swatch: '#f9ab25' },
  { id: 'mint', label: 'Mint', swatch: '#7fd1b5' },
  { id: 'sky', label: 'Sky', swatch: '#8fc3ee' },
  { id: 'coral', label: 'Coral', swatch: '#ff9f80' },
  { id: 'lilac', label: 'Lilac', swatch: '#c3abe8' },
  { id: 'sand', label: 'Sand', swatch: '#d9c3a0' },
] as const;
export type Cover = (typeof COVERS)[number]['id'];

interface ThemeContextType {
  theme: Mode;
  toggleTheme: () => void;
  cover: Cover;
  setCover: (cover: Cover) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/** @public */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Mode>(() => {
    const stored = localStorage.getItem('moneyos-theme');
    if (stored === 'light' || stored === 'dark') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [cover, setCover] = useState<Cover>(() => {
    const stored = localStorage.getItem('moneyos-cover');
    return COVERS.find((c) => c.id === stored)?.id ?? 'marigold';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    localStorage.setItem('moneyos-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.cover = cover;
    localStorage.setItem('moneyos-cover', cover);
  }, [cover]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return <ThemeContext.Provider value={{ theme, toggleTheme, cover, setCover }}>{children}</ThemeContext.Provider>;
}

/** @throws If used outside ThemeProvider. @public */
export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

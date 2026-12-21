import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type BrandAccent = 'emerald' | 'indigo' | 'blue' | 'violet' | 'teal';

export const ACCENT_PRESETS: { id: BrandAccent; name: string; swatch: string; desc: string }[] = [
  { id: 'emerald', name: 'Emerald', swatch: '#057A55', desc: 'HRNest Default' },
  { id: 'teal', name: 'Ocean Teal', swatch: '#0D9488', desc: 'Fresh & Calm' },
  { id: 'blue', name: 'Sky Blue', swatch: '#0284C7', desc: 'Corporate Classic' },
  { id: 'indigo', name: 'Indigo', swatch: '#4F46E5', desc: 'Modern SaaS' },
  { id: 'violet', name: 'Royal Violet', swatch: '#7C3AED', desc: 'Creative Studio' },
];

interface ThemeContextValue {
  theme: Theme;
  accent: BrandAccent;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setAccent: (accent: BrandAccent) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem('hrnest_theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialAccent(): BrandAccent {
  if (typeof window === 'undefined') return 'emerald';
  const stored = localStorage.getItem('hrnest_accent') as BrandAccent | null;
  if (stored && ACCENT_PRESETS.some((p) => p.id === stored)) return stored;
  return 'emerald';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [accent, setAccent] = useState<BrandAccent>(getInitialAccent);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('hrnest_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    localStorage.setItem('hrnest_accent', accent);
  }, [accent]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <ThemeContext.Provider value={{ theme, accent, toggleTheme, setTheme, setAccent }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

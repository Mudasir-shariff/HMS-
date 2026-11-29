'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

interface ShellUiContextValue {
  hideMobileBottomNav: boolean;
  setHideMobileBottomNav: (hide: boolean) => void;
}

const ShellUiContext = createContext<ShellUiContextValue>({
  hideMobileBottomNav: false,
  setHideMobileBottomNav: () => {},
});

export function ShellUiProvider({ children }: { children: ReactNode }) {
  const [hideMobileBottomNav, setHideMobileBottomNav] = useState(false);
  return (
    <ShellUiContext.Provider value={{ hideMobileBottomNav, setHideMobileBottomNav }}>
      {children}
    </ShellUiContext.Provider>
  );
}

export function useShellUi() {
  return useContext(ShellUiContext);
}

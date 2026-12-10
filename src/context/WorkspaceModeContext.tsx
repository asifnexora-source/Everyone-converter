import React, { createContext, useContext, useState } from 'react';

export type WorkspaceMode = 'original' | 'live';

interface WorkspaceModeContextValue {
  mode: WorkspaceMode;
  setMode: (next: WorkspaceMode) => void;
}

const WorkspaceModeContext = createContext<WorkspaceModeContextValue>({
  mode: 'live',
  setMode: () => undefined,
});

export const WorkspaceModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<WorkspaceMode>(() => {
    try {
      const saved = localStorage.getItem('ec_workspace_mode');
      return saved === 'original' ? 'original' : 'live';
    } catch {
      return 'live';
    }
  });

  const setMode = (next: WorkspaceMode) => {
    setModeState(next);
    try {
      localStorage.setItem('ec_workspace_mode', next);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <WorkspaceModeContext.Provider value={{ mode, setMode }}>
      {children}
    </WorkspaceModeContext.Provider>
  );
};

export function useWorkspaceMode(): WorkspaceModeContextValue {
  return useContext(WorkspaceModeContext);
}

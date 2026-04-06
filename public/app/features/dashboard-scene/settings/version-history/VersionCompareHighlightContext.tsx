import { createContext, type ReactNode, useContext } from 'react';

export type VersionCompareHighlightContextValue = {
  /** Panel ids (v1 id / v2 spec.id) to outline in preview panes */
  changedPanelIds: Set<number>;
};

const defaultValue: VersionCompareHighlightContextValue = {
  changedPanelIds: new Set(),
};

const VersionCompareHighlightContext = createContext<VersionCompareHighlightContextValue>(defaultValue);

export function VersionCompareHighlightProvider({
  changedPanelIds,
  children,
}: {
  changedPanelIds: Set<number>;
  children: ReactNode;
}) {
  return (
    <VersionCompareHighlightContext.Provider value={{ changedPanelIds }}>{children}</VersionCompareHighlightContext.Provider>
  );
}

export function useVersionCompareHighlight(): VersionCompareHighlightContextValue {
  return useContext(VersionCompareHighlightContext);
}

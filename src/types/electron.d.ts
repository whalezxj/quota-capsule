import { QuotaSnapshot, EdgeState } from './quota';

export interface AppPathsConfig {
  codexDir: string;
  geminiDir: string;
  agyExePath: string;
}

export interface AppSettings {
  refreshIntervalMinutes: number;
  alwaysOnTop: boolean;
  autoStart: boolean;
  theme: 'dark' | 'light' | 'system';
  transparency: number;
  paths: AppPathsConfig;
}

export interface IElectronAPI {
  getQuotaData: () => Promise<QuotaSnapshot>;
  loadSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => void;
  toggleExpand: (isExpanded: boolean) => void;
  setAlwaysOnTop: (alwaysOnTop: boolean) => void;
  updateRefreshInterval: (intervalMinutes: number) => void;
  setAutoStart: (autoStart: boolean) => void;
  minimizeWindow: () => void;
  closeWindow: () => void;
  openExternal: (url: string) => void;
  setTransparency: (opacity: number) => void;
  onQuotaUpdate: (callback: (data: QuotaSnapshot) => void) => () => void;
  onEdgeStateChange: (callback: (state: EdgeState) => void) => () => void;
  onToggleExpandState: (callback: (expanded: boolean) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: IElectronAPI;
  }
}
import { contextBridge, ipcRenderer } from 'electron';
import { QuotaSnapshot, EdgeState } from '../src/types/quota';
import { AppSettings } from './config';

contextBridge.exposeInMainWorld('electronAPI', {
  getQuotaData: (): Promise<QuotaSnapshot> => ipcRenderer.invoke('get-quota-data'),
  loadSettings: (): Promise<AppSettings> => ipcRenderer.invoke('load-settings'),
  saveSettings: (settings: AppSettings) => ipcRenderer.send('save-settings', settings),
  toggleExpand: (isExpanded: boolean) => ipcRenderer.send('toggle-expand', isExpanded),
  setAlwaysOnTop: (alwaysOnTop: boolean) => ipcRenderer.send('set-always-on-top', alwaysOnTop),
  updateRefreshInterval: (intervalMinutes: number) => ipcRenderer.send('update-refresh-interval', intervalMinutes),
  setAutoStart: (autoStart: boolean) => ipcRenderer.send('set-auto-start', autoStart),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  closeWindow: () => ipcRenderer.send('close-window'),
  openExternal: (url: string) => ipcRenderer.send('open-external', url),
  setTransparency: (opacity: number) => ipcRenderer.send('set-transparency', opacity),
  onQuotaUpdate: (callback: (data: QuotaSnapshot) => void) => {
    const listener = (_event: unknown, data: QuotaSnapshot) => callback(data);
    ipcRenderer.on('quota-updated', listener);
    return () => {
      ipcRenderer.removeListener('quota-updated', listener);
    };
  },
  onEdgeStateChange: (callback: (state: EdgeState) => void) => {
    const listener = (_event: unknown, state: EdgeState) => callback(state);
    ipcRenderer.on('edge-state-changed', listener);
    return () => {
      ipcRenderer.removeListener('edge-state-changed', listener);
    };
  },
  onToggleExpandState: (callback: (expanded: boolean) => void) => {
    const listener = (_event: unknown, expanded: boolean) => callback(expanded);
    ipcRenderer.on('toggle-expand-state', listener);
    return () => {
      ipcRenderer.removeListener('toggle-expand-state', listener);
    };
  },
});

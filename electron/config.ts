import fs from 'fs';
import path from 'path';
import os from 'os';

export interface AppPathsConfig {
  codexDir: string;        // ~/.codex
  geminiDir: string;       // ~/.gemini
  agyExePath: string;      // agy CLI executable path
}

export interface AppSettings {
  refreshIntervalMinutes: number;
  alwaysOnTop: boolean;
  autoStart: boolean;
  theme: 'dark' | 'light' | 'system';
  transparency: number; // 0-100, 100 = fully opaque
  paths: AppPathsConfig;
}

const configDir = path.join(os.homedir(), '.quota-capsule');
const configFile = path.join(configDir, 'config.json');

// Cross-platform default paths
function defaultPaths(): AppPathsConfig {
  const home = os.homedir();
  const isWindows = process.platform === 'win32';

  let agyDefault = 'agy';
  if (isWindows) {
    agyDefault = path.join(home, 'AppData', 'Local', 'agy', 'bin', 'agy.exe');
  } else if (process.platform === 'darwin') {
    agyDefault = path.join(home, 'Library', 'Application Support', 'agy', 'bin', 'agy');
  } else {
    agyDefault = path.join(home, '.local', 'share', 'agy', 'bin', 'agy');
  }

  return {
    codexDir: path.join(home, '.codex'),
    geminiDir: path.join(home, '.gemini'),
    agyExePath: agyDefault,
  };
}

const defaultSettings: AppSettings = {
  refreshIntervalMinutes: 15,
  alwaysOnTop: true,
  autoStart: false,
  theme: 'dark',
  transparency: 100,
  paths: defaultPaths(),
};

export function loadSettings(): AppSettings {
  try {
    if (fs.existsSync(configFile)) {
      const raw = fs.readFileSync(configFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        ...defaultSettings,
        ...parsed,
        paths: { ...defaultSettings.paths, ...(parsed.paths || {}) },
      };
    }
  } catch (err) {
    console.error('Error loading config:', err);
  }
  return { ...defaultSettings, paths: defaultPaths() };
}

export function saveSettings(settings: AppSettings): void {
  try {
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }
    fs.writeFileSync(configFile, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving config:', err);
  }
}

// Get settings with fresh paths (in case OS/user changed)
export function getEffectivePaths(): AppPathsConfig {
  const settings = loadSettings();
  return settings.paths;
}

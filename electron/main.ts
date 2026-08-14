import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { parseCodexQuota } from './parsers/codex';
import { parseGeminiQuota } from './parsers/gemini';
import { loadSettings, saveSettings, AppSettings } from './config';
import { QuotaSnapshot, EdgeState } from '../src/types/quota';
import { runCaptureSequence } from './capture';

app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.commandLine.appendSwitch('disable-http-cache');

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
// Track whether the app is intentionally quitting (vs. just closing the window)
let isQuitting = false;
let refreshIntervalTimer: NodeJS.Timeout | null = null;
let mouseCheckTimer: NodeJS.Timeout | null = null;

let isExpanded = false;
let currentEdge: 'left' | 'right' | 'top' | 'bottom' | null = null;
let isHiddenToEdge = false;
let currentRefreshMinutes = 15;
// Store the workArea of the monitor the window snapped to (for multi-monitor stability)
let snappedWorkArea: Electron.Rectangle | null = null;
// Saved edge state before expanding, to restore after collapsing back to capsule
let savedEdgeBeforeExpand: 'left' | 'right' | 'top' | 'bottom' | null = null;
let savedHiddenBeforeExpand = false;
let savedWorkAreaBeforeExpand: Electron.Rectangle | null = null;

const CAPSULE_WIDTH = 360;
const CAPSULE_HEIGHT = 145;
const EXPANDED_WIDTH = 840;
const EXPANDED_HEIGHT = 800;
const VISIBLE_HANDLE_WIDTH = 56;

async function fetchQuotaSnapshot(forceRefresh = false): Promise<QuotaSnapshot> {
  const codex = await parseCodexQuota();
  const gemini = parseGeminiQuota(forceRefresh, (updatedGemini) => {
    // When agy completes asynchronously in the background, send updated snapshot to renderer!
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('quota-updated', { codex, gemini: updatedGemini });
    }
  });
  return { codex, gemini };
}

function notifyEdgeState() {
  if (!mainWindow) return;
  const state: EdgeState = {
    isSnapped: currentEdge !== null,
    edge: currentEdge,
    isHidden: isHiddenToEdge,
  };
  mainWindow.webContents.send('edge-state-changed', state);
}

function checkEdgeSnappingAndHover() {
  if (!mainWindow || isExpanded) return;

  const bounds = mainWindow.getBounds();
  const cursor = screen.getCursorScreenPoint();

  // If already hidden to edge, use the stored workArea for hover detection
  // (ensures multi-monitor stability — window may be partially off-screen)
  if (isHiddenToEdge && currentEdge && snappedWorkArea) {
    const workArea = snappedWorkArea;
    let isMouseOver = false;

    if (currentEdge === 'left') {
      isMouseOver =
        cursor.x >= workArea.x &&
        cursor.x <= workArea.x + VISIBLE_HANDLE_WIDTH &&
        cursor.y >= bounds.y &&
        cursor.y <= bounds.y + bounds.height;
    } else if (currentEdge === 'right') {
      isMouseOver =
        cursor.x >= workArea.x + workArea.width - VISIBLE_HANDLE_WIDTH &&
        cursor.x <= workArea.x + workArea.width &&
        cursor.y >= bounds.y &&
        cursor.y <= bounds.y + bounds.height;
    } else if (currentEdge === 'top') {
      isMouseOver =
        cursor.y >= workArea.y &&
        cursor.y <= workArea.y + VISIBLE_HANDLE_WIDTH &&
        cursor.x >= bounds.x &&
        cursor.x <= bounds.x + bounds.width;
    } else if (currentEdge === 'bottom') {
      isMouseOver =
        cursor.y >= workArea.y + workArea.height - VISIBLE_HANDLE_WIDTH &&
        cursor.y <= workArea.y + workArea.height &&
        cursor.x >= bounds.x &&
        cursor.x <= bounds.x + bounds.width;
    }

    if (isMouseOver) {
      isHiddenToEdge = false;
      snappedWorkArea = null;
      if (currentEdge === 'left') {
        mainWindow.setPosition(workArea.x, bounds.y);
      } else if (currentEdge === 'right') {
        mainWindow.setPosition(workArea.x + workArea.width - CAPSULE_WIDTH, bounds.y);
      } else if (currentEdge === 'top') {
        mainWindow.setPosition(bounds.x, workArea.y);
      } else if (currentEdge === 'bottom') {
        mainWindow.setPosition(bounds.x, workArea.y + workArea.height - CAPSULE_HEIGHT);
      }
      notifyEdgeState();
    }
    return;
  }

  // Not hidden — detect edge snapping (use window center for robust monitor detection)
  const windowScreen = screen.getDisplayNearestPoint({
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  });
  const workArea = windowScreen.workArea;
  const SNAP_THRESHOLD = 35;

  const isNearLeft = bounds.x <= workArea.x + SNAP_THRESHOLD;
  const isNearRight = bounds.x + bounds.width >= workArea.x + workArea.width - SNAP_THRESHOLD;
  const isNearTop = bounds.y <= workArea.y + SNAP_THRESHOLD;
  const isNearBottom = bounds.y + bounds.height >= workArea.y + workArea.height - SNAP_THRESHOLD;

  if (isNearLeft) {
    currentEdge = 'left';
  } else if (isNearRight) {
    currentEdge = 'right';
  } else if (isNearTop) {
    currentEdge = 'top';
  } else if (isNearBottom) {
    currentEdge = 'bottom';
  } else {
    if (currentEdge !== null) {
      currentEdge = null;
      isHiddenToEdge = false;
      snappedWorkArea = null;
      notifyEdgeState();
    }
    return;
  }

  // Check if mouse is over the window
  let isMouseOver = false;
  if (currentEdge === 'left') {
    isMouseOver =
      cursor.x >= workArea.x &&
      cursor.x <= workArea.x + CAPSULE_WIDTH &&
      cursor.y >= bounds.y &&
      cursor.y <= bounds.y + bounds.height;
  } else if (currentEdge === 'right') {
    isMouseOver =
      cursor.x >= workArea.x + workArea.width - CAPSULE_WIDTH &&
      cursor.x <= workArea.x + workArea.width &&
      cursor.y >= bounds.y &&
      cursor.y <= bounds.y + bounds.height;
  } else if (currentEdge === 'top') {
    isMouseOver =
      cursor.y >= workArea.y &&
      cursor.y <= workArea.y + CAPSULE_HEIGHT &&
      cursor.x >= bounds.x &&
      cursor.x <= bounds.x + bounds.width;
  } else if (currentEdge === 'bottom') {
    isMouseOver =
      cursor.y >= workArea.y + workArea.height - CAPSULE_HEIGHT &&
      cursor.y <= workArea.y + workArea.height &&
      cursor.x >= bounds.x &&
      cursor.x <= bounds.x + bounds.width;
  }

  if (!isMouseOver && !isHiddenToEdge) {
    // Mouse left — hide to edge
    isHiddenToEdge = true;
    snappedWorkArea = { ...workArea };
    if (currentEdge === 'left') {
      mainWindow.setPosition(workArea.x - CAPSULE_WIDTH + VISIBLE_HANDLE_WIDTH, bounds.y);
    } else if (currentEdge === 'right') {
      mainWindow.setPosition(workArea.x + workArea.width - VISIBLE_HANDLE_WIDTH, bounds.y);
    } else if (currentEdge === 'top') {
      mainWindow.setPosition(bounds.x, workArea.y - CAPSULE_HEIGHT + VISIBLE_HANDLE_WIDTH);
    } else if (currentEdge === 'bottom') {
      mainWindow.setPosition(bounds.x, workArea.y + workArea.height - VISIBLE_HANDLE_WIDTH);
    }
    notifyEdgeState();
  }
}

function startRefreshTimer(minutes: number) {
  if (refreshIntervalTimer) clearInterval(refreshIntervalTimer);
  currentRefreshMinutes = minutes;
  refreshIntervalTimer = setInterval(async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const snapshot = await fetchQuotaSnapshot(true);
      mainWindow.webContents.send('quota-updated', snapshot);
    }
  }, minutes * 60 * 1000);
}

// Loads the crisp multi-resolution ICO tray icon from bundled assets,
// falling back to an embedded PNG so the tray always renders.
function loadTrayIcon(): Electron.NativeImage {
  const candidates = [
    path.join(app.getAppPath(), 'assets', 'tray-icon.ico'),
    path.join(__dirname, '..', 'assets', 'tray-icon.ico'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const img = nativeImage.createFromPath(p);
        if (!img.isEmpty()) return img;
      }
    } catch {
      // keep searching
    }
  }
  const fallbackPng = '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';
  return nativeImage.createFromDataURL(`data:image/png;base64,${fallbackPng}`);
}

function createTray() {
  const icon = loadTrayIcon();
  tray = new Tray(icon);
  tray.setToolTip('AI 订阅额度监控胶囊');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示 / 隐藏窗口',
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: '展开 / 折叠大盘',
      click: () => {
        isExpanded = !isExpanded;
        setWindowDimensions(isExpanded);
        mainWindow?.webContents.send('toggle-expand-state', isExpanded);
      },
    },
    {
      label: '刷新数据',
      click: async () => {
        if (mainWindow) {
          const snapshot = await fetchQuotaSnapshot(true);
          mainWindow.webContents.send('quota-updated', snapshot);
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出应用',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

function setWindowDimensions(expanded: boolean) {
  if (!mainWindow) return;
  const bounds = mainWindow.getBounds();
  // Use window center for screen detection (more robust at monitor boundaries)
  const currentScreen = screen.getDisplayNearestPoint({
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  });
  const workArea = currentScreen.workArea;

  const newWidth = expanded ? EXPANDED_WIDTH : CAPSULE_WIDTH;
  // Clamp height to fit within the screen work area (prevents bottom cutoff on small screens)
  const rawHeight = expanded ? EXPANDED_HEIGHT : CAPSULE_HEIGHT;
  const newHeight = Math.min(rawHeight, workArea.height - 16);

  let newX = bounds.x;
  let newY = bounds.y;

  if (newX + newWidth > workArea.x + workArea.width) {
    newX = workArea.x + workArea.width - newWidth - 10;
  }
  if (newY + newHeight > workArea.y + workArea.height) {
    newY = workArea.y + workArea.height - newHeight - 10;
  }

  mainWindow.setResizable(true);
  mainWindow.setBounds({
    x: Math.max(workArea.x, newX),
    y: Math.max(workArea.y, newY),
    width: newWidth,
    height: newHeight,
  });
  mainWindow.setResizable(false);
}

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth } = primaryDisplay.workAreaSize;

  const initialX = Math.max(20, screenWidth - CAPSULE_WIDTH - 40);
  const initialY = 60;

  mainWindow = new BrowserWindow({
    width: CAPSULE_WIDTH,
    height: CAPSULE_HEIGHT,
    x: initialX,
    y: initialY,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    show: true,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    title: 'AI 订阅额度监控胶囊',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      webSecurity: false,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // Apply saved transparency on startup
  const settings = loadSettings();
  if (settings.transparency) {
    mainWindow.setOpacity(settings.transparency / 100);
  }

  if (process.env.VITE_DEV_SERVER_URL) {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const loadWithRetry = (attempts = 0) => {
      if (!mainWindow) return;
      mainWindow.loadURL(devUrl).then(() => {
        mainWindow?.show();
        mainWindow?.focus();
      }).catch(() => {
        if (attempts < 20) {
          setTimeout(() => loadWithRetry(attempts + 1), 300);
        }
      });
    };
    loadWithRetry();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html')).then(() => {
      mainWindow?.show();
      mainWindow?.focus();
    });
  }

  createTray();
  startRefreshTimer(15);

  // Intercept window close: hide to tray instead of actually closing
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mouseCheckTimer = setInterval(() => {
    checkEdgeSnappingAndHover();
  }, 150);
}

ipcMain.handle('get-quota-data', async () => {
  return await fetchQuotaSnapshot(true);
});

ipcMain.handle('load-settings', () => {
  return loadSettings();
});

ipcMain.on('save-settings', (_event, settings: AppSettings) => {
  saveSettings(settings);
});

ipcMain.on('open-external', (_event, url: string) => {
  shell.openExternal(url);
});

ipcMain.on('set-transparency', (_event, opacity: number) => {
  if (mainWindow) {
    // opacity: 100 = fully opaque, 0 = fully transparent
    mainWindow.setOpacity(opacity / 100);
  }
});

ipcMain.on('toggle-expand', (_event, expanded: boolean) => {
  if (expanded) {
    // Save the current edge state before expanding
    savedEdgeBeforeExpand = currentEdge;
    savedHiddenBeforeExpand = isHiddenToEdge;
    if (currentEdge && mainWindow) {
      const bounds = mainWindow.getBounds();
      const display = screen.getDisplayNearestPoint({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
      savedWorkAreaBeforeExpand = { ...display.workArea };
    } else {
      savedWorkAreaBeforeExpand = null;
    }
    // Clear edge state while expanded
    currentEdge = null;
    isHiddenToEdge = false;
    snappedWorkArea = null;
    notifyEdgeState();
  }
  isExpanded = expanded;
  setWindowDimensions(expanded);

  // After collapsing, restore the edge state
  if (!expanded && savedEdgeBeforeExpand && savedWorkAreaBeforeExpand) {
    currentEdge = savedEdgeBeforeExpand;
    isHiddenToEdge = savedHiddenBeforeExpand;
    snappedWorkArea = savedWorkAreaBeforeExpand;
    const wa = savedWorkAreaBeforeExpand;
    const b = mainWindow?.getBounds();
    const x = b?.x ?? 0;
    const y = b?.y ?? 0;
    if (isHiddenToEdge) {
      // Restore to hidden concentric-circle position
      if (currentEdge === 'left') {
        mainWindow?.setPosition(wa.x - CAPSULE_WIDTH + VISIBLE_HANDLE_WIDTH, y);
      } else if (currentEdge === 'right') {
        mainWindow?.setPosition(wa.x + wa.width - VISIBLE_HANDLE_WIDTH, y);
      } else if (currentEdge === 'top') {
        mainWindow?.setPosition(x, wa.y - CAPSULE_HEIGHT + VISIBLE_HANDLE_WIDTH);
      } else if (currentEdge === 'bottom') {
        mainWindow?.setPosition(x, wa.y + wa.height - VISIBLE_HANDLE_WIDTH);
      }
    } else {
      // Restore to capsule-at-edge position so edge detection re-snaps it
      if (currentEdge === 'left') {
        mainWindow?.setPosition(wa.x, y);
      } else if (currentEdge === 'right') {
        mainWindow?.setPosition(wa.x + wa.width - CAPSULE_WIDTH, y);
      } else if (currentEdge === 'top') {
        mainWindow?.setPosition(x, wa.y);
      } else if (currentEdge === 'bottom') {
        mainWindow?.setPosition(x, wa.y + wa.height - CAPSULE_HEIGHT);
      }
    }
    notifyEdgeState();
    // Clear saved state
    savedEdgeBeforeExpand = null;
    savedHiddenBeforeExpand = false;
    savedWorkAreaBeforeExpand = null;
  }
});

ipcMain.on('set-always-on-top', (_event, alwaysOnTop: boolean) => {
  if (mainWindow) {
    if (alwaysOnTop) {
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    } else {
      mainWindow.setAlwaysOnTop(false);
    }
  }
});

ipcMain.on('update-refresh-interval', (_event, minutes: number) => {
  startRefreshTimer(minutes);
});

ipcMain.on('set-auto-start', (_event, autoStart: boolean) => {
  app.setLoginItemSettings({
    openAtLogin: autoStart,
    path: app.getPath('exe'),
  });
});

ipcMain.on('minimize-window', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.on('close-window', () => {
  if (mainWindow) {
    mainWindow.hide();
  }
});

app.whenReady().then(() => {
  createWindow();

  // Automated README screenshot capture (dev-only tooling, gated by env flag).
  // Runs the real app with real data, drives every UI state, then quits.
  if (process.env.QC_CAPTURE === '1' && mainWindow) {
    const win = mainWindow;
    win.webContents.once('did-finish-load', () => {
      runCaptureSequence({
        win,
        outDir: path.join(app.getAppPath(), 'docs', 'screenshots'),
        expand: (expanded) => {
          isExpanded = expanded;
          if (expanded) {
            currentEdge = null;
            isHiddenToEdge = false;
            snappedWorkArea = null;
            notifyEdgeState();
          }
          setWindowDimensions(expanded);
          win.webContents.send('toggle-expand-state', expanded);
        },
        forceDock: () => {
          isExpanded = false;
          currentEdge = 'right';
          isHiddenToEdge = true;
          snappedWorkArea = null;
          notifyEdgeState();
        },
        stopTimers: () => {
          if (refreshIntervalTimer) { clearInterval(refreshIntervalTimer); refreshIntervalTimer = null; }
          if (mouseCheckTimer) { clearInterval(mouseCheckTimer); mouseCheckTimer = null; }
        },
      }).then(() => {
        isQuitting = true;
        app.quit();
      }).catch((err) => {
        console.error('[capture] sequence failed:', err);
        isQuitting = true;
        app.quit();
      });
    });
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (refreshIntervalTimer) clearInterval(refreshIntervalTimer);
  if (mouseCheckTimer) clearInterval(mouseCheckTimer);
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

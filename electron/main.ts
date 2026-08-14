import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, shell } from 'electron';
import path from 'path';
import { parseCodexQuota } from './parsers/codex';
import { parseGeminiQuota } from './parsers/gemini';
import { loadSettings, saveSettings, AppSettings } from './config';
import { QuotaSnapshot, EdgeState } from '../src/types/quota';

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

function createTray() {
  // Programmatic capsule icon (64x64 PNG base64) — works cross-platform
  const iconBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAD+ElEQVR4nO2bP2gUURDGD40aDBJRohJCYiQJRiJGPLAQJFZikUoLbYKFCFoFBSsJYiMiVinExhRiIRYqFjb+KWzURkEiIkowCCpCFFSQa578FlYul3375u3t7lxuT/gswt3ufN/7Zt7s25tSyfGvbdWarR2dm45v7B6c2dw38hT0Du8zjYgt/aOviK+rZ/juug3dk6vbO0Zd/GKJQ1qbVL1AkPa1nWNe5Du7ei9oB542cMWKlW3rY4nzgWZYdRtIEZxtFaCZyVeLEOmEZrS9DdSFJQVPO6i8wc5WKOvXonugPFfY1V/kAv7TDkQLOL+Q9g8RpEEjt7Z5oCWAdgDaaAmQ1422HRo3A0cOm8GJo2Z46nQkhk5NBJ8By1oAyG4/e8KMTJ8zow8umfKb64mw+8lVs/PG+UCcrERJTQBI77g8GQSdlLALe55PB6LiooYQoK98ILBtlqTjxMAZ/fsP6giAxQkib+JRwHksRi4CkIsaKy5xBIuSqQAorU3UhV23L3q5QSQAF+TCSYM69v6OmZp/bK59eWkeLXwwL37OW8Fnrnx+Zk5+vJ/4fjiUopyKAJD33crGZmcCwpCtVCp1YfbX10CQ8Xe3vFNCIoJTAJ+VZ9XufX9bN2kbcAjC+ojgSodYAdhmpCueJfEoIUgraU1IJAD2ka76wt/fuZGvBqkhiTFud7AKQAvqujB21CBeDZwnSQUvAeiuJJVdm7yPE+hYxQJgGdcFyUNt4iFIQepQXLw4WiwADxzLZfWlLqA3EAvg2vq4mTbhWtBzuFybmgB0a9qEa0FKpiaAawdg69MmXAsWJclOECmApAH69GdBnXQ1XK2yrSGKFEDSBJ2Ze6hOOsTNb6+d8dqaIWsjJHkAyrP9tYGHJdcWCGzPBFYBOHdzXVS7IFL5JeQ5x/BuhaXtcFgU86wJND7S5wD2/7gnwlgB+KLP8RduyFIIiJN2klUP4ToTcJ4HcAHfw08KJIGm9ZSI1Xnw8iFejun/vQRIKkJ1emBXBKFZcYnCZyCMm/iuL2kf8mIBehMejWlAehTmLUAI6SmRBijavu8HEr0Y4bxAukPkAZyZ9N1hXa/GuKnr0TlL0N5Kcz0TAaodQauZR41gW6ax8cnzzAWIEoMUSeMVGkWNlab2pEU6UwFqQVEiVRAFEqwehKJAOoU/luA79b75bQgBGh0tAfj5uHYQqgIU/neCjJJoB6GFnqG9P0pMV2kHogUWv8RomXYgWmDxg5mBItYB7P9/doi5Ou2A8gYzUovmhopUDJkTWDI5xh+K0BNgfetILfNDzSwC5J1jtDihGYsitvcapmaYii9pB57GqlPwnHPDcUIwWLWcxIB0OELvIv4PR1ZUq+blSA8AAAAASUVORK5CYII=';
  const icon = nativeImage.createFromDataURL(`data:image/png;base64,${iconBase64}`);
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

app.whenReady().then(createWindow);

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

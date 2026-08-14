import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { GeminiQuota } from '../../src/types/quota';
import { getEffectivePaths } from '../config';

function formatCountdown(targetIsoString: string | null): string {
  if (!targetIsoString) return '未重置';
  const target = new Date(targetIsoString).getTime();
  const now = Date.now();
  const diffMs = target - now;
  if (diffMs <= 0) return '即将重置';

  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  if (diffHours >= 24) {
    const days = Math.floor(diffHours / 24);
    const hours = diffHours % 24;
    return `${days}天${hours}小时`;
  }
  if (diffHours > 0) {
    return `${diffHours}小时${diffMinutes}分钟`;
  }
  return `${diffMinutes}分钟`;
}

function findAgyExe(): string {
  const paths = getEffectivePaths();
  if (paths.agyExePath && fs.existsSync(paths.agyExePath)) {
    return paths.agyExePath;
  }
  // Fallback to platform default
  const isWindows = process.platform === 'win32';
  const home = process.env.USERPROFILE || process.env.HOME || '~';
  const localAgy = isWindows
    ? path.join(home, 'AppData', 'Local', 'agy', 'bin', 'agy.exe')
    : path.join(home, '.local', 'share', 'agy', 'bin', 'agy');
  if (fs.existsSync(localAgy)) return localAgy;
  return 'agy';
}

function scanGeminiActiveDates(): { activeDates: string[]; totalSessions: number } {
  const paths = getEffectivePaths();
  const geminiDir = paths.geminiDir;
  const tmpDir = path.join(geminiDir, 'tmp');
  const activeDatesSet = new Set<string>();
  let totalSessions = 0;

  function scan(dirPath: string) {
    if (!fs.existsSync(dirPath)) return;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        scan(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        totalSessions++;
        try {
          const stat = fs.statSync(fullPath);
          const dateStr = stat.mtime.toISOString().substring(0, 10);
          activeDatesSet.add(dateStr);
        } catch {
          // ignore
        }
      }
    }
  }

  try {
    scan(tmpDir);
  } catch (err) {
    console.error('Error scanning Gemini dir:', err);
  }

  return {
    activeDates: Array.from(activeDatesSet).sort(),
    totalSessions,
  };
}

let cachedGeminiResult: GeminiQuota = {
  planName: 'Antigravity (Google AI)',
  weeklyRemainingPercent: 100,
  fiveHourRemainingPercent: 100,
  claudeWeeklyRemainingPercent: 100,
  claudeFiveHourRemainingPercent: 100,
  weeklyResetsAt: null,
  fiveHourResetsAt: null,
  weeklyResetCountdown: '计算中...',
  fiveHourResetCountdown: '计算中...',
  activeDates: [],
  totalSessions: 0,
  lastUpdated: new Date().toISOString(),
  status: 'loading',
  errorMessage: '正在后台同步 agy 配额...',
};
let lastFetchTime = 0;
let isFetching = false;

export function parseGeminiQuota(forceRefresh = false, onAsyncUpdate?: (data: GeminiQuota) => void): GeminiQuota {
  const { activeDates, totalSessions } = scanGeminiActiveDates();
  const now = Date.now();

  const fallbackResult: GeminiQuota = {
    ...cachedGeminiResult,
    activeDates,
    totalSessions,
    weeklyResetCountdown: formatCountdown(cachedGeminiResult.weeklyResetsAt),
    fiveHourResetCountdown: formatCountdown(cachedGeminiResult.fiveHourResetsAt),
  };

  // If cached and fresh (less than 5 mins) and not force refresh -> return cached immediately
  if (!forceRefresh && now - lastFetchTime < 5 * 60 * 1000) {
    return fallbackResult;
  }

  // Trigger non-blocking background fetch if not already fetching
  if (!isFetching) {
    isFetching = true;
    const agyExe = findAgyExe();

    execFile(
      agyExe,
      ['-p', '/usage', '--output-format', 'json'],
      { timeout: 45000, maxBuffer: 10 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        isFetching = false;

        if (error) {
          console.error('Error running agy (background):', error.message);
          const errMsg = stderr || error.message || '';
          const isAuthError =
            errMsg.toLowerCase().includes('login') ||
            errMsg.toLowerCase().includes('auth') ||
            errMsg.toLowerCase().includes('credential') ||
            errMsg.toLowerCase().includes('not logged') ||
            errMsg.toLowerCase().includes('unauthorized');
          const isNotFound = (error as any)?.code === 'ENOENT';

          cachedGeminiResult = {
            ...cachedGeminiResult,
            status: 'error' as GeminiQuota['status'],
            errorMessage: isNotFound
              ? `未找到 agy 可执行文件 (${agyExe})，请在设置中配置正确的 agy 路径`
              : isAuthError
                ? '未登录 agy CLI，请在终端执行 agy login 登录'
                : `agy 命令执行失败: ${error.message}`,
            lastUpdated: new Date().toISOString(),
          };
          lastFetchTime = Date.now(); // still cache the error to avoid rapid retries
          if (onAsyncUpdate) {
            onAsyncUpdate(cachedGeminiResult);
          }
          return;
        }

        try {
          const result = JSON.parse(stdout);
          const groups = result.command?.data?.groups || [];

          let weeklyRemainingPercent = 100;
          let fiveHourRemainingPercent = 100;
          let claudeWeeklyRemainingPercent = 100;
          let claudeFiveHourRemainingPercent = 100;
          let weeklyResetsAt: string | null = null;
          let fiveHourResetsAt: string | null = null;

          for (const group of groups) {
            if (group.name === 'Gemini Models') {
              for (const bucket of group.buckets || []) {
                if (bucket.window === 'weekly') {
                  weeklyRemainingPercent = Math.round((bucket.remaining_fraction || 0) * 1000) / 10;
                  weeklyResetsAt = bucket.reset_time || null;
                } else if (bucket.window === '5h') {
                  fiveHourRemainingPercent = Math.round((bucket.remaining_fraction || 0) * 1000) / 10;
                  fiveHourResetsAt = bucket.reset_time || null;
                }
              }
            } else if (group.name === 'Claude and GPT models') {
              for (const bucket of group.buckets || []) {
                if (bucket.window === 'weekly') {
                  claudeWeeklyRemainingPercent = Math.round((bucket.remaining_fraction || 0) * 1000) / 10;
                } else if (bucket.window === '5h') {
                  claudeFiveHourRemainingPercent = Math.round((bucket.remaining_fraction || 0) * 1000) / 10;
                }
              }
            }
          }

          const freshResult: GeminiQuota = {
            planName: 'Antigravity (Google AI)',
            weeklyRemainingPercent,
            fiveHourRemainingPercent,
            claudeWeeklyRemainingPercent,
            claudeFiveHourRemainingPercent,
            weeklyResetsAt,
            fiveHourResetsAt,
            weeklyResetCountdown: formatCountdown(weeklyResetsAt),
            fiveHourResetCountdown: formatCountdown(fiveHourResetsAt),
            activeDates,
            totalSessions,
            lastUpdated: new Date().toISOString(),
            status: 'ok',
          };

          cachedGeminiResult = freshResult;
          lastFetchTime = Date.now();

          if (onAsyncUpdate) {
            onAsyncUpdate(freshResult);
          }
        } catch (parseErr) {
          console.error('Error parsing agy json output:', parseErr);
        }
      }
    );
  }

  return fallbackResult;
}

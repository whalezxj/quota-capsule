import fs from 'fs';
import path from 'path';
import { CodexQuota, TokenUsagePoint } from '../../src/types/quota';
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
  if (diffHours > 0) return `${diffHours}小时${diffMinutes}分钟`;
  return `${diffMinutes}分钟`;
}

export async function parseCodexQuota(): Promise<CodexQuota> {
  const paths = getEffectivePaths();
  const codexDir = paths.codexDir;
  const authFile = path.join(codexDir, 'auth.json');
  const sessionsDir = path.join(codexDir, 'sessions');

  // Check if Codex directory exists
  if (!fs.existsSync(codexDir)) {
    return {
      planType: 'unknown',
      remainingPercent: 100,
      usedPercent: 0,
      resetsAt: null,
      resetCountdown: '未知',
      tokenHistory: [],
      activeDates: [],
      totalSessions: 0,
      lastUpdated: new Date().toISOString(),
      status: 'error',
      errorMessage: `未找到 Codex 数据目录 (${codexDir})，请先安装 Codex CLI`,
    };
  }

  if (!fs.existsSync(authFile) && !fs.existsSync(sessionsDir)) {
    return {
      planType: 'unknown',
      remainingPercent: 100,
      usedPercent: 0,
      resetsAt: null,
      resetCountdown: '未知',
      tokenHistory: [],
      activeDates: [],
      totalSessions: 0,
      lastUpdated: new Date().toISOString(),
      status: 'error',
      errorMessage: '未检测到 Codex 登录信息，请在终端执行 codex login 登录',
    };
  }

  let planType = 'plus';
  let usedPercent = 0;
  let remainingPercent = 100;
  let resetsAt: string | null = null;
  const activeDatesSet = new Set<string>();
  const dailyTokensMap = new Map<string, TokenUsagePoint>();
  let totalSessions = 0;
  let latestTokenEventTimestamp = 0;

  // 1. Parse auth.json for JWT plan_type
  try {
    if (fs.existsSync(authFile)) {
      const authContent = fs.readFileSync(authFile, 'utf-8');
      const authJson = JSON.parse(authContent);
      if (authJson.tokens?.id_token) {
        const parts = authJson.tokens.id_token.split('.');
        if (parts.length >= 2) {
          const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const payloadJsonStr = Buffer.from(payloadBase64, 'base64').toString('utf-8');
          const payload = JSON.parse(payloadJsonStr);
          const customAuth = payload['https://api.openai.com/auth'];
          if (customAuth?.chatgpt_plan_type) {
            planType = customAuth.chatgpt_plan_type;
          }
        }
      }
    }
  } catch (err) {
    console.error('Error parsing Codex auth.json:', err);
  }

  // 2. Scan sessions directory
  function scanDirectory(dirPath: string) {
    if (!fs.existsSync(dirPath)) return;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        scanDirectory(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        totalSessions++;
        try {
          const content = fs.readFileSync(fullPath, 'utf-8');
          const lines = content.split('\n');
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const event = JSON.parse(line);
              if (event.timestamp) {
                activeDatesSet.add(event.timestamp.substring(0, 10));
              }
              if (event.type === 'event_msg' && event.payload?.type === 'token_count') {
                const info = event.payload.info;
                const rateLimits = event.payload.rate_limits;
                const eventTime = event.timestamp ? new Date(event.timestamp).getTime() : 0;
                if (eventTime > latestTokenEventTimestamp && rateLimits?.primary) {
                  latestTokenEventTimestamp = eventTime;
                  usedPercent = Math.min(100, Math.max(0, rateLimits.primary.used_percent || 0));
                  remainingPercent = Math.max(0, 100 - usedPercent);
                  if (rateLimits.primary.resets_at) {
                    resetsAt = new Date(rateLimits.primary.resets_at * 1000).toISOString();
                  }
                }
                if (info?.last_token_usage && event.timestamp) {
                  const dateStr = event.timestamp.substring(0, 10);
                  const last = info.last_token_usage;
                  const existing = dailyTokensMap.get(dateStr) || {
                    date: dateStr, inputTokens: 0, outputTokens: 0, reasoningTokens: 0, totalTokens: 0,
                  };
                  existing.inputTokens += last.input_tokens || 0;
                  existing.outputTokens += last.output_tokens || 0;
                  existing.reasoningTokens += last.reasoning_output_tokens || 0;
                  existing.totalTokens += last.total_tokens || 0;
                  dailyTokensMap.set(dateStr, existing);
                }
              }
            } catch { /* skip */ }
          }
        } catch { /* skip */ }
      }
    }
  }

  try { scanDirectory(sessionsDir); } catch (err) { console.error('Error scanning Codex sessions:', err); }

  const tokenHistory = Array.from(dailyTokensMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);

  return {
    planType,
    remainingPercent: Math.round(remainingPercent * 10) / 10,
    usedPercent: Math.round(usedPercent * 10) / 10,
    resetsAt,
    resetCountdown: formatCountdown(resetsAt),
    tokenHistory,
    activeDates: Array.from(activeDatesSet).sort(),
    totalSessions,
    lastUpdated: new Date().toISOString(),
    status: 'ok',
  };
}
export interface TokenUsagePoint {
  date: string;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
}

export interface CodexQuota {
  planType: string;
  remainingPercent: number;
  usedPercent: number;
  resetsAt: string | null;
  resetCountdown: string;
  tokenHistory: TokenUsagePoint[];
  activeDates: string[];
  totalSessions: number;
  lastUpdated: string;
  status: 'ok' | 'error' | 'loading';
  errorMessage?: string;
}

export interface GeminiQuota {
  planName: string;
  weeklyRemainingPercent: number;
  fiveHourRemainingPercent: number;
  claudeWeeklyRemainingPercent: number;
  claudeFiveHourRemainingPercent: number;
  weeklyResetsAt: string | null;
  fiveHourResetsAt: string | null;
  weeklyResetCountdown: string;
  fiveHourResetCountdown: string;
  activeDates: string[];
  totalSessions: number;
  lastUpdated: string;
  status: 'ok' | 'error' | 'loading';
  errorMessage?: string;
}

export interface QuotaSnapshot {
  codex: CodexQuota;
  gemini: GeminiQuota;
}

export interface EdgeState {
  isSnapped: boolean;
  edge: 'left' | 'right' | 'top' | 'bottom' | null;
  isHidden: boolean;
}

export interface AppConfig {
  refreshIntervalMinutes: number;
  alwaysOnTop: boolean;
  autoStart: boolean;
}

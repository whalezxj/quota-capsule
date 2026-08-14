import React, { useState, useEffect } from 'react';
import { QuotaSnapshot } from '../types/quota';
import { TokenChart } from './TokenChart';
import { HeatmapCalendar } from './HeatmapCalendar';
import { OpenAiLogo, GeminiLogo } from './OfficialLogos';
import { useTheme, ThemeMode } from '../contexts/ThemeContext';
import { AppSettings, AppPathsConfig } from '../types/electron';
import {
  RefreshCw, Minimize2, X, Clock, Layers, Settings, CheckCircle2, Sun, Moon, Monitor, FolderOpen, Droplets,
} from 'lucide-react';

interface DashboardPanelProps {
  snapshot: QuotaSnapshot;
  onCollapse: () => void;
  onRefresh: () => void;
  loading: boolean;
}

export const DashboardPanel: React.FC<DashboardPanelProps> = ({
  snapshot,
  onCollapse,
  onRefresh,
  loading,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'codex' | 'gemini' | 'settings'>('overview');

  // Settings State with Persistence
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(() => {
    return localStorage.getItem('capsule_always_on_top') !== 'false';
  });
  const [refreshInterval, setRefreshInterval] = useState<number>(() => {
    return Number(localStorage.getItem('capsule_refresh_interval')) || 15;
  });
  const [autoStart, setAutoStart] = useState<boolean>(() => {
    return localStorage.getItem('capsule_auto_start') === 'true';
  });
  const [transparency, setTransparency] = useState<number>(() => {
    return Number(localStorage.getItem('capsule_transparency')) || 100;
  });
  const [saveSuccessToast, setSaveSuccessToast] = useState(false);
  const { mode: themeMode, setMode: setThemeMode } = useTheme();

  const [paths, setPaths] = useState<AppPathsConfig>({
    codexDir: '',
    geminiDir: '',
    agyExePath: '',
  });

  useEffect(() => {
    window.electronAPI?.loadSettings().then((s: AppSettings) => {
      if (s.paths) setPaths(s.paths);
    });
  }, []);

  const { codex, gemini } = snapshot;

  const totalTokensSum = codex.tokenHistory.reduce((acc, curr) => acc + curr.totalTokens, 0);

  // Compute 5-level intensity and token detail maps from Codex token history
  const codexIntensityMap = React.useMemo(() => {
    const map = new Map<string, number>();
    const maxTokens = Math.max(1, ...codex.tokenHistory.map(d => d.totalTokens));
    for (const d of codex.tokenHistory) {
      const ratio = d.totalTokens / maxTokens;
      if (ratio <= 0.25) map.set(d.date, 1);
      else if (ratio <= 0.5) map.set(d.date, 2);
      else if (ratio <= 0.75) map.set(d.date, 3);
      else map.set(d.date, 4);
    }
    return map;
  }, [codex.tokenHistory]);

  const codexTokensMap = React.useMemo(() => {
    const map = new Map<string, { total: number; input: number; output: number }>();
    for (const d of codex.tokenHistory) {
      map.set(d.date, { total: d.totalTokens, input: d.inputTokens, output: d.outputTokens });
    }
    return map;
  }, [codex.tokenHistory]);

  const toggleAlwaysOnTopHandler = () => {
    const nextVal = !alwaysOnTop;
    setAlwaysOnTop(nextVal);
    localStorage.setItem('capsule_always_on_top', String(nextVal));
    window.electronAPI?.setAlwaysOnTop(nextVal);
  };

  const handleRefreshIntervalChange = (mins: number) => {
    setRefreshInterval(mins);
    localStorage.setItem('capsule_refresh_interval', String(mins));
    window.electronAPI?.updateRefreshInterval(mins);
  };

  const toggleAutoStartHandler = () => {
    const nextVal = !autoStart;
    setAutoStart(nextVal);
    localStorage.setItem('capsule_auto_start', String(nextVal));
    window.electronAPI?.setAutoStart(nextVal);
  };

  const handleSaveSettings = () => {
    localStorage.setItem('capsule_always_on_top', String(alwaysOnTop));
    localStorage.setItem('capsule_refresh_interval', String(refreshInterval));
    localStorage.setItem('capsule_auto_start', String(autoStart));
    localStorage.setItem('capsule_transparency', String(transparency));

    window.electronAPI?.setAlwaysOnTop(alwaysOnTop);
    window.electronAPI?.updateRefreshInterval(refreshInterval);
    window.electronAPI?.setAutoStart(autoStart);
    window.electronAPI?.setTransparency(transparency);

    window.electronAPI?.saveSettings({
      refreshIntervalMinutes: refreshInterval,
      alwaysOnTop,
      autoStart,
      theme: themeMode,
      transparency,
      paths,
    });

    setSaveSuccessToast(true);
    setTimeout(() => setSaveSuccessToast(false), 2500);
  };

  return (
    <div className="w-full h-full bg-[var(--bg-app)] border border-[var(--border)] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
      {/* Header bar with drag region & window actions */}
      <div className="bg-[var(--bg-header)] border-b border-[var(--border)] px-4 py-3 flex items-center justify-between drag-region">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <h1 className="text-sm font-bold text-[var(--text)] tracking-wide">
              订阅额度监控中心
            </h1>
          </div>
          <span className="text-xs text-[var(--text-muted)] font-mono">v1.0.0</span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center bg-[var(--bg-input)] border border-[var(--border)] rounded-lg p-1 no-drag gap-1">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'overview'
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-card)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>概览</span>
          </button>
          <button
            onClick={() => setActiveTab('codex')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'codex'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-card)]'
            }`}
          >
            <OpenAiLogo className="w-3.5 h-3.5 text-emerald-400" />
            <span>Codex 详情</span>
          </button>
          <button
            onClick={() => setActiveTab('gemini')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'gemini'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-card)]'
            }`}
          >
            <GeminiLogo className="w-3.5 h-3.5" />
            <span>Gemini 详情</span>
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'settings'
                ? 'bg-[var(--border-hover)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-card)]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>设置</span>
          </button>
        </div>

        {/* Window action buttons */}
        <div className="flex items-center gap-1.5 no-drag">
          <button
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors disabled:opacity-50"
            title="刷新数据"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={onCollapse}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors"
            title="收起为胶囊"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => window.electronAPI?.closeWindow()}
            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-[var(--text-muted)] hover:text-rose-400 transition-colors"
            title="隐藏到系统托盘"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content Area with vertical scrolling & extra bottom padding */}
      <div className="flex-1 overflow-y-auto p-5 pb-14 space-y-5">
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* Top Cards Grid */}
            <div className="grid grid-cols-2 gap-4">
              {/* Codex Overview Card */}
              <div
                onClick={() => setActiveTab('codex')}
                className="bg-[var(--bg-card)] border border-[var(--border)]/60 hover:border-emerald-500/50 rounded-xl p-4 transition-all space-y-3 cursor-pointer group"
              >
                {codex.status === 'error' && codex.errorMessage && (
                  <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5 text-[11px] text-rose-400 no-drag" onClick={e => e.stopPropagation()}>
                    <span className="text-xs flex-shrink-0">⚠️</span>
                    <span className="flex-1">{codex.errorMessage}</span>
                    <button
                      onClick={() => window.electronAPI?.openExternal('https://github.com/openai/codex')}
                      className="px-2 py-0.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded text-[10px] font-medium transition-colors flex-shrink-0"
                    >安装指南</button>
                  </div>
                )}
                {codex.status === 'loading' && (
                  <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 text-[11px] text-emerald-400">
                    <span className="animate-spin text-xs">⏳</span>
                    <span>正在解析本地 Codex 数据...</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <OpenAiLogo className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[var(--text)] group-hover:text-emerald-400 transition-colors">OpenAI Codex</h3>
                      <span className="text-[11px] text-emerald-400 font-mono uppercase bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                        {codex.planType} 套餐
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-bold font-mono text-emerald-400">
                      {codex.remainingPercent}%
                    </span>
                    <p className="text-[10px] text-[var(--text-muted)]">剩余额度</p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="w-full bg-[var(--progress-bg)] rounded-full h-3 p-0.5 border border-[var(--border)]/60 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full transition-all duration-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                      style={{ width: `${codex.remainingPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                    <span>已用 {codex.usedPercent}%</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                      重置：{codex.resetCountdown}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--border)]/40 flex justify-between text-xs text-[var(--text-secondary)]">
                  <span className="text-[var(--text-muted)]">近30天 Tokens 汇总</span>
                  <span className="font-mono font-semibold text-emerald-400">
                    {(totalTokensSum / 1000).toFixed(1)}k
                  </span>
                </div>
              </div>

              {/* Gemini Overview Card */}
              <div
                onClick={() => setActiveTab('gemini')}
                className="bg-[var(--bg-card)] border border-[var(--border)]/60 hover:border-sky-500/50 rounded-xl p-4 transition-all space-y-3 cursor-pointer group"
              >
                {gemini.status === 'error' && gemini.errorMessage && (
                  <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5 text-[11px] text-rose-400 no-drag" onClick={e => e.stopPropagation()}>
                    <span className="text-xs flex-shrink-0">⚠️</span>
                    <span className="flex-1">{gemini.errorMessage}</span>
                    <button
                      onClick={() => window.electronAPI?.openExternal('https://github.com/google-gemini/generative-ai-js')}
                      className="px-2 py-0.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded text-[10px] font-medium transition-colors flex-shrink-0"
                    >安装指南</button>
                  </div>
                )}
                {gemini.status === 'loading' && (
                  <div className="flex items-center gap-1.5 bg-sky-500/10 border border-sky-500/20 rounded-lg px-2.5 py-1.5 text-[11px] text-sky-400">
                    <span className="animate-spin text-xs">⏳</span>
                    <span>正在后台同步 agy 配额数据...</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                      <GeminiLogo className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[var(--text)] group-hover:text-sky-400 transition-colors">Google Gemini</h3>
                      <span className="text-[11px] text-sky-400 bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-500/20">
                        Antigravity
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-bold font-mono text-sky-400">
                      {gemini.weeklyRemainingPercent}%
                    </span>
                    <p className="text-[10px] text-[var(--text-muted)]">周剩余额度</p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="w-full bg-[var(--progress-bg)] rounded-full h-3 p-0.5 border border-[var(--border)]/60 overflow-hidden">
                    <div
                      className="bg-sky-500 h-full rounded-full transition-all duration-500 shadow-[0_0_8px_rgba(56,189,248,0.5)]"
                      style={{ width: `${gemini.weeklyRemainingPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                    <span>5小时额度 {gemini.fiveHourRemainingPercent}%</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                      周刷新：{gemini.weeklyResetCountdown}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--border)]/40 flex justify-between text-xs text-[var(--text-secondary)]">
                  <span className="text-[var(--text-muted)]">Claude/GPT 限额</span>
                  <span className="font-mono font-semibold text-sky-400">
                    {gemini.claudeWeeklyRemainingPercent}%
                  </span>
                </div>
              </div>
            </div>

            {/* Token Consumption Chart */}
            <TokenChart data={codex.tokenHistory} title="OpenAI Codex Token 消耗趋势 (近30天)" />
          </div>
        )}

        {/* CODEX DEDICATED TAB */}
        {activeTab === 'codex' && (
          <div className="space-y-5 pb-6">
            <div className="bg-[var(--bg-card)] border border-[var(--border)]/60 rounded-xl p-5 space-y-4 shadow-md">
              {codex.status === 'error' && codex.errorMessage && (
                <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2 text-xs text-rose-400">
                  <span className="flex-shrink-0">⚠️</span>
                  <span className="flex-1">{codex.errorMessage}</span>
                  <button
                    onClick={() => window.electronAPI?.openExternal('https://github.com/openai/codex')}
                    className="px-2 py-0.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded text-[10px] font-medium transition-colors flex-shrink-0"
                  >安装指南</button>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <OpenAiLogo className="w-7 h-7 text-emerald-400" />
                  <div>
                    <h3 className="text-base font-bold text-[var(--text)]">ChatGPT Codex 订阅状态</h3>
                    <p className="text-xs text-[var(--text-muted)]">自动检测自本地 ~/.codex/ 凭证与会话日志</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono font-bold text-xs border border-emerald-500/30 uppercase">
                    Plan: {codex.planType}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-2">
                <div className="bg-[var(--bg-card)] rounded-lg p-3 border border-[var(--border)]/50">
                  <span className="text-xs text-[var(--text-muted)] block mb-1">剩余额度</span>
                  <span className="text-xl font-bold font-mono text-emerald-400">
                    {codex.remainingPercent}%
                  </span>
                </div>
                <div className="bg-[var(--bg-card)] rounded-lg p-3 border border-[var(--border)]/50">
                  <span className="text-xs text-[var(--text-muted)] block mb-1">重置倒计时</span>
                  <span className="text-sm font-bold font-mono text-[var(--text)]">
                    {codex.resetCountdown}
                  </span>
                </div>
                <div className="bg-[var(--bg-card)] rounded-lg p-3 border border-[var(--border)]/50">
                  <span className="text-xs text-[var(--text-muted)] block mb-1">历史总会话数</span>
                  <span className="text-xl font-bold font-mono text-[var(--text)]">
                    {codex.totalSessions}
                  </span>
                </div>
              </div>
            </div>

            <TokenChart data={codex.tokenHistory} title="Codex 每日 Token 消耗分布" />

            {/* GitHub Style Contribution Graph for Codex */}
            <HeatmapCalendar
              activeDates={codex.activeDates}
              colorScheme="emerald"
              title="Codex 活跃日历"
              dailyIntensity={codexIntensityMap}
              dailyTokens={codexTokensMap}
            />
          </div>
        )}

        {/* GEMINI DEDICATED TAB */}
        {activeTab === 'gemini' && (
          <div className="space-y-5 pb-6">
            <div className="bg-[var(--bg-card)] border border-[var(--border)]/60 rounded-xl p-5 space-y-4 shadow-md">
              {gemini.status === 'error' && gemini.errorMessage && (
                <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2 text-xs text-rose-400">
                  <span className="flex-shrink-0">⚠️</span>
                  <span className="flex-1">{gemini.errorMessage}</span>
                  <button
                    onClick={() => window.electronAPI?.openExternal('https://github.com/google-gemini/generative-ai-js')}
                    className="px-2 py-0.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded text-[10px] font-medium transition-colors flex-shrink-0"
                  >安装指南</button>
                </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <GeminiLogo className="w-7 h-7" />
                  <div>
                    <h3 className="text-base font-bold text-[var(--text)]">Google Gemini (Antigravity)</h3>
                    <p className="text-xs text-[var(--text-muted)]">自动解析自 agy CLI /usage 实时输出</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 font-mono font-bold text-xs border border-sky-500/30">
                  AI 家庭组订阅
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Gemini Models Bucket */}
                <div className="bg-[var(--bg-card)] rounded-xl p-4 border border-[var(--border)]/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text)]">Gemini Models</span>
                    <span className="text-xs text-[var(--text-muted)]">Pro / Flash</span>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--text-muted)]">周额度剩余</span>
                        <span className="font-mono font-bold text-sky-400">
                          {gemini.weeklyRemainingPercent}%
                        </span>
                      </div>
                      <div className="w-full bg-[var(--progress-bg)] rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-sky-500 h-full rounded-full"
                          style={{ width: `${gemini.weeklyRemainingPercent}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--text-muted)]">5小时额度剩余</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {gemini.fiveHourRemainingPercent}%
                        </span>
                      </div>
                      <div className="w-full bg-[var(--progress-bg)] rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full"
                          style={{ width: `${gemini.fiveHourRemainingPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Claude & GPT Models Bucket */}
                <div className="bg-[var(--bg-card)] rounded-xl p-4 border border-[var(--border)]/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text)]">Claude & Third Party</span>
                    <span className="text-xs text-[var(--text-muted)]">Opus / Sonnet</span>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--text-muted)]">周额度剩余</span>
                        <span className="font-mono font-bold text-sky-400">
                          {gemini.claudeWeeklyRemainingPercent}%
                        </span>
                      </div>
                      <div className="w-full bg-[var(--progress-bg)] rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-sky-500 h-full rounded-full"
                          style={{ width: `${gemini.claudeWeeklyRemainingPercent}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[var(--text-muted)]">5小时额度剩余</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {gemini.claudeFiveHourRemainingPercent}%
                        </span>
                      </div>
                      <div className="w-full bg-[var(--progress-bg)] rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full"
                          style={{ width: `${gemini.claudeFiveHourRemainingPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Gemini active calendar (no token data available from agy) */}
            <HeatmapCalendar
              activeDates={gemini.activeDates}
              colorScheme="sky"
              title="Gemini 活跃日历"
            />
          </div>
        )}

        {/* SETTINGS TAB WITH THEME + PATH CONFIG */}
        {activeTab === 'settings' && (
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-5 space-y-5 shadow-md">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h3 className="text-sm font-bold text-[var(--text)]">应用首选项与配置保存</h3>
              {saveSuccessToast && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5" /><span>配置已保存！</span>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {/* Theme Selector */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--text)]">主题外观</h4>
                  <p className="text-[11px] text-[var(--text-muted)]">选择暗色/亮色或跟随系统</p>
                </div>
                <div className="flex bg-[var(--bg-input)] border border-[var(--border)] rounded-lg p-0.5 gap-0.5">
                  {([
                    ['dark', '暗色', Moon],
                    ['light', '亮色', Sun],
                    ['system', '跟随系统', Monitor],
                  ] as [ThemeMode, string, React.FC<{ className?: string }>][]).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      onClick={() => setThemeMode(key)}
                      className={`px-2.5 py-1 text-[10px] font-medium rounded-md flex items-center gap-1 transition-all ${
                        themeMode === key ? 'bg-emerald-500 text-white shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      <Icon className="w-3 h-3" /><span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Transparency slider */}
              <div className="pt-3 border-t border-[var(--border)]">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      窗口透明度
                    </h4>
                    <p className="text-[11px] text-[var(--text-muted)]">0 = 完全透明，100 = 完全不透明</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[var(--text)]">{transparency}%</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={100}
                  value={transparency}
                  onChange={(e) => setTransparency(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-[var(--text-muted)] mt-0.5">
                  <span>透明</span>
                  <span>实心</span>
                </div>
              </div>

              {/* Always on top */}
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--text)]">窗口始终置顶</h4>
                  <p className="text-[11px] text-[var(--text-muted)]">胶囊悬浮在所有窗口最前端</p>
                </div>
                <button onClick={toggleAlwaysOnTopHandler} className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${alwaysOnTop ? 'bg-emerald-500' : 'bg-[var(--border)]'}`}>
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${alwaysOnTop ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {/* Refresh Interval */}
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--text)]">自动刷新间隔</h4>
                  <p className="text-[11px] text-[var(--text-muted)]">后台轮询同步配额数据的频率</p>
                </div>
                <select value={refreshInterval} onChange={(e) => handleRefreshIntervalChange(Number(e.target.value))}
                  className="bg-[var(--bg-input)] border border-[var(--border)] text-xs rounded-lg px-3 py-1.5 text-[var(--text)] focus:outline-none focus:border-emerald-500">
                  <option value={5}>每 5 分钟</option>
                  <option value={15}>每 15 分钟</option>
                  <option value={30}>每 30 分钟</option>
                  <option value={60}>每 1 小时</option>
                </select>
              </div>

              {/* Auto Start */}
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--text)]">开机自动启动</h4>
                  <p className="text-[11px] text-[var(--text-muted)]">系统登录后自动后台启动</p>
                </div>
                <button onClick={toggleAutoStartHandler} className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${autoStart ? 'bg-emerald-500' : 'bg-[var(--border)]'}`}>
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${autoStart ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {/* Path Configuration */}
              <div className="pt-3 border-t border-[var(--border)] space-y-3">
                <div className="flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <h4 className="text-xs font-semibold text-[var(--text)]">本地数据路径配置（开源适配）</h4>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">其他用户可自定义 Codex / Gemini / agy 的本地路径，适配不同操作系统和安装位置</p>

                <div className="space-y-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Codex 数据目录 (~/.codex)</label>
                    <input type="text" value={paths.codexDir} onChange={(e) => setPaths(p => ({ ...p, codexDir: e.target.value }))}
                      className="w-full bg-[var(--bg-input)] border border-[var(--border)] text-xs rounded-lg px-3 py-1.5 text-[var(--text)] focus:outline-none focus:border-emerald-500 font-mono" />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Gemini 数据目录 (~/.gemini)</label>
                    <input type="text" value={paths.geminiDir} onChange={(e) => setPaths(p => ({ ...p, geminiDir: e.target.value }))}
                      className="w-full bg-[var(--bg-input)] border border-[var(--border)] text-xs rounded-lg px-3 py-1.5 text-[var(--text)] focus:outline-none focus:border-emerald-500 font-mono" />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">agy CLI 可执行文件路径</label>
                    <input type="text" value={paths.agyExePath} onChange={(e) => setPaths(p => ({ ...p, agyExePath: e.target.value }))}
                      className="w-full bg-[var(--bg-input)] border border-[var(--border)] text-xs rounded-lg px-3 py-1.5 text-[var(--text)] focus:outline-none focus:border-emerald-500 font-mono" />
                  </div>
                </div>
              </div>

              {/* Save Button */}
              <div className="pt-4 border-t border-[var(--border)] flex justify-end gap-3">
                <button onClick={handleSaveSettings} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-2 transition-all shadow-md active:scale-95">
                  <CheckCircle2 className="w-3.5 h-3.5" /><span>保存设置并生效</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

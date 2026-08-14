import React from 'react';
import { CodexQuota, GeminiQuota } from '../types/quota';
import { RefreshCw, Maximize2 } from 'lucide-react';
import { OpenAiLogo, GeminiLogo } from './OfficialLogos';

interface CapsuleWidgetProps {
  codex: CodexQuota;
  gemini: GeminiQuota;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onRefresh: () => void;
  loading: boolean;
}

export const CapsuleWidget: React.FC<CapsuleWidgetProps> = ({
  codex, gemini, isExpanded, onToggleExpand, onRefresh, loading,
}) => {
  const getStatusColor = (percent: number) => {
    if (percent > 50) return { bar: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]', text: 'text-emerald-400' };
    if (percent > 20) return { bar: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]', text: 'text-amber-400' };
    return { bar: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]', text: 'text-rose-400' };
  };
  const cs = getStatusColor(codex.remainingPercent);
  const gs = getStatusColor(gemini.weeklyRemainingPercent);

  return (
    <div className="w-full h-full bg-[var(--capsule-bg)] border border-[var(--border)] rounded-2xl p-2.5 shadow-2xl flex flex-col justify-between drag-region hover:border-[var(--border-hover)] transition-all select-none">
      <div className="flex items-center justify-between px-1 mb-1">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)] tracking-wide">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>订阅额度监控</span>
        </div>
        <div className="flex items-center gap-1 no-drag">
          <button onClick={onRefresh} disabled={loading} className="p-1 rounded-md hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors disabled:opacity-50" title="刷新数据">
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={onToggleExpand} className="p-1 rounded-md hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors" title={isExpanded ? '收起' : '展开大盘'}>
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {/* Codex Bar */}
        <div onClick={onToggleExpand} className="no-drag cursor-pointer bg-[var(--capsule-bar-bg)] hover:bg-[var(--bg-card)] border border-[var(--border)] hover:border-emerald-500/50 rounded-xl px-2.5 py-1.5 transition-all flex items-center gap-2 shadow-sm">
          <div className="flex items-center gap-1.5 w-[110px] flex-shrink-0 overflow-hidden">
            <OpenAiLogo className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span className="text-xs font-semibold text-[var(--text)] flex-shrink-0">Codex</span>
            <span className="text-[9px] px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono uppercase flex-shrink-0 whitespace-nowrap">{codex.planType}</span>
          </div>
          <div className="flex-1 bg-[var(--progress-bg)] rounded-full h-3 p-0.5 border border-[var(--border)] overflow-hidden relative min-w-0">
            <div className={`h-full rounded-full transition-all duration-700 ease-out ${cs.bar}`} style={{ width: `${Math.max(4, codex.remainingPercent)}%` }} />
          </div>
          <div className="flex items-center justify-end w-[48px] flex-shrink-0">
            <span className={`text-xs font-bold font-mono ${cs.text}`}>{codex.remainingPercent}%</span>
          </div>
        </div>

        {/* Gemini Bar */}
        <div onClick={onToggleExpand} className="no-drag cursor-pointer bg-[var(--capsule-bar-bg)] hover:bg-[var(--bg-card)] border border-[var(--border)] hover:border-sky-500/50 rounded-xl px-2.5 py-1.5 transition-all flex items-center gap-2 shadow-sm">
          <div className="flex items-center gap-1.5 w-[110px] flex-shrink-0 overflow-hidden">
            <GeminiLogo className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-xs font-semibold text-[var(--text)] flex-shrink-0">Gemini</span>
            <span className="text-[9px] px-1 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 font-mono flex-shrink-0 whitespace-nowrap">周限额</span>
          </div>
          <div className="flex-1 bg-[var(--progress-bg)] rounded-full h-3 p-0.5 border border-[var(--border)] overflow-hidden relative min-w-0">
            <div className={`h-full rounded-full transition-all duration-700 ease-out ${gs.bar}`} style={{ width: `${Math.max(4, gemini.weeklyRemainingPercent)}%` }} />
          </div>
          <div className="flex items-center justify-end w-[48px] flex-shrink-0">
            <span className={`text-xs font-bold font-mono ${gs.text}`}>{gemini.weeklyRemainingPercent}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
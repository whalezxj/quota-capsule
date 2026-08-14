import React, { useState } from 'react';
import { createPortal } from 'react-dom';

interface HeatmapCalendarProps {
  activeDates: string[];
  colorScheme: 'emerald' | 'sky';
  title?: string;
  dailyIntensity?: Map<string, number>;
  dailyTokens?: Map<string, { total: number; input: number; output: number }>;
}

type CalendarDimension = 'year-days' | 'year-months' | 'month-days';

interface HoveredCell {
  dateStr: string;
  displayTitle?: string;
  isActive: boolean;
  intensity: number;
  tokens?: { total: number; input: number; output: number };
  x: number;
  y: number;
  cellBottom: number;
}

export const HeatmapCalendar: React.FC<HeatmapCalendarProps> = ({
  activeDates,
  colorScheme,
  title = '活跃日历',
  dailyIntensity,
  dailyTokens,
}) => {
  const [dimension, setDimension] = useState<CalendarDimension>('year-days');
  const [hovered, setHovered] = useState<HoveredCell | null>(null);
  const activeSet = new Set(activeDates);
  const today = new Date();

  const intensityColors: Record<string, string[]> = {
    emerald: ['bg-[var(--progress-bg)]', 'bg-emerald-900/70', 'bg-emerald-700/80', 'bg-emerald-500/80', 'bg-emerald-400'],
    sky: ['bg-[var(--progress-bg)]', 'bg-sky-900/70', 'bg-sky-700/80', 'bg-sky-500/80', 'bg-sky-400'],
  };
  const colors = intensityColors[colorScheme];

  const getIntensity = (dateStr: string, isActive: boolean): number => {
    if (!isActive) return 0;
    if (dailyIntensity?.has(dateStr)) return Math.max(1, Math.min(4, dailyIntensity.get(dateStr)!));
    return 3;
  };

  const cellClass = (dateStr: string, isActive: boolean) => {
    const intensity = getIntensity(dateStr, isActive);
    let cls = colors[intensity];
    if (intensity >= 3) {
      cls += colorScheme === 'emerald' ? ' shadow-[0_0_3px_rgba(16,185,129,0.45)]' : ' shadow-[0_0_3px_rgba(56,189,248,0.45)]';
    }
    return cls;
  };

  const showTooltip = (e: React.MouseEvent, dateStr: string, isActive: boolean) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setHovered({
      dateStr,
      isActive,
      intensity: getIntensity(dateStr, isActive),
      tokens: dailyTokens?.get(dateStr),
      x: rect.left + rect.width / 2,
      y: rect.top,
      cellBottom: rect.bottom,
    });
  };

  // Tooltip rendered via portal at body level, clamped to stay within viewport
  const renderTooltip = () => {
    if (!hovered || typeof document === 'undefined') return null;
    const TOOLTIP_H = 110; // approximate tooltip height in px
    // show below the cell if it's near the top of the viewport, otherwise above
    const showBelow = hovered.y < 140;
    const top = showBelow ? hovered.cellBottom + 6 : hovered.y - 6;
    const transform = showBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)';
    return createPortal(
      <div
        className="fixed z-[999] pointer-events-none bg-[var(--bg-input)] border border-[var(--border)] rounded-lg px-3 py-2 shadow-xl text-xs"
        style={{ left: hovered.x, top, transform }}
      >
        <div className="font-semibold text-[var(--text)] mb-1">{hovered.displayTitle || formatDate(hovered.dateStr)}</div>
        {hovered.tokens && hovered.tokens.input + hovered.tokens.output > 0 ? (
          <div className="space-y-0.5 text-[var(--text-muted)]">
            <div className="flex justify-between gap-3"><span>总 Token</span><span className="font-mono text-[var(--text)] font-semibold">{formatTokens(hovered.tokens.total)}</span></div>
            <div className="flex justify-between gap-3"><span>输入</span><span className="font-mono text-[var(--text-secondary)]">{formatTokens(hovered.tokens.input)}</span></div>
            <div className="flex justify-between gap-3"><span>输出</span><span className="font-mono text-[var(--text-secondary)]">{formatTokens(hovered.tokens.output)}</span></div>
          </div>
        ) : (
          <div className="text-[var(--text-muted)]">
            {hovered.isActive
              ? <span className="text-emerald-400 font-semibold">🔥 活跃{hovered.displayTitle && hovered.tokens && hovered.tokens.total > 0 ? ` ${hovered.tokens.total} 天` : ''}</span>
              : <span>未活动</span>}
          </div>
        )}
        <div className="mt-1 pt-1 border-t border-[var(--border)] text-[10px] text-[var(--text-muted)]">
          强度: {'●'.repeat(Math.max(1, hovered.intensity))}{'○'.repeat(Math.max(0, 4 - hovered.intensity))}
        </div>
      </div>,
      document.body,
    );
  };

  const formatDate = (ds: string) => {
    const d = new Date(ds);
    if (isNaN(d.getTime())) return ds; // not a real date (e.g. month label) — show as-is
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  };
  const formatTokens = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

  // ========== YEAR-DAYS (52 weeks, GitHub style) ==========
  const renderYearDays = () => {
    const todayDay = today.getDay();
    const currentWeekStart = new Date(today);
    currentWeekStart.setDate(today.getDate() - todayDay);
    const totalWeeks = 52;
    const weeks: { dateStr: string; isActive: boolean }[][] = [];
    const monthLabels: { name: string; weekIndex: number }[] = [];
    let lastMonthKey = -1;

    for (let w = 0; w < totalWeeks; w++) {
      const week: { dateStr: string; isActive: boolean }[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(currentWeekStart);
        date.setDate(currentWeekStart.getDate() - (totalWeeks - 1 - w) * 7 + d);
        const ds = date.toISOString().substring(0, 10);
        week.push({ dateStr: ds, isActive: activeSet.has(ds) });
        if (d === 0) {
          const mk = date.getMonth();
          if (mk !== lastMonthKey) {
            lastMonthKey = mk;
            monthLabels.push({ name: date.toLocaleDateString('zh-CN', { month: 'short' }).replace('月', ''), weekIndex: w });
          }
        }
      }
      weeks.push(week);
    }
    const flat = weeks.flat();
    const activeCount = flat.filter(d => d.isActive).length;

    return (
      <div>
        <div className="flex gap-1.5" onMouseLeave={() => setHovered(null)}>
          <div className="flex flex-col gap-[3px] pt-[18px] pr-1 select-none">
            {['', '一', '', '三', '', '五', ''].map((l, i) => (
              <span key={i} className="text-[9px] leading-[9px] font-mono text-[var(--text-muted)] h-[9px] w-3 text-center">{l}</span>
            ))}
          </div>
          <div className="flex-1">
            <div className="relative h-[18px] mb-[3px]">
              {monthLabels.map((m, i) => (
                <span key={i} className="absolute top-0 text-[9px] font-mono text-[var(--text-muted)]" style={{ left: `${m.weekIndex * 13}px` }}>{m.name}月</span>
              ))}
            </div>
            <div className="grid grid-rows-7 grid-flow-col gap-[3px]">
              {flat.map(day => (
                <div key={day.dateStr}
                  onMouseEnter={e => showTooltip(e, day.dateStr, day.isActive)}
                  className={`w-[9px] h-[9px] rounded-[2px] ${cellClass(day.dateStr, day.isActive)}`} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-[10px] text-[var(--text-muted)]">
          <span>一年前</span>
          <span>近一年活跃 <strong className="text-emerald-400 font-bold">{activeCount}</strong> 天</span>
          <span>今天</span>
        </div>
      </div>
    );
  };

  // ========== YEAR-MONTHS (bar chart, pixel-height bars) ==========
  const renderYearMonths = () => {
    const months: { label: string; active: number; isCurrent: boolean; year: number; monthIdx: number }[] = [];
    let totalActive = 0;
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const label = d.toLocaleDateString('zh-CN', { month: 'short' }).replace('月', '');
      const y = d.getFullYear(), m = d.getMonth();
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      let active = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (activeSet.has(ds)) active++;
      }
      totalActive += active;
      months.push({ label, active, isCurrent: y === today.getFullYear() && m === today.getMonth(), year: y, monthIdx: m });
    }
    const maxActive = Math.max(1, ...months.map(m => m.active));
    const BAR_MAX = 90; // px

    return (
      <div onMouseLeave={() => setHovered(null)}>
        <div className="flex items-end gap-2 h-[140px]">
          {months.map((m, i) => {
            const barPx = Math.max(4, Math.round((m.active / maxActive) * BAR_MAX));
            const barColor = m.active === 0
              ? 'var(--progress-bg)'
              : colorScheme === 'emerald' ? '#10b981' : '#38bdf8';
            return (
              <div key={i} className="flex-1 h-full flex flex-col items-center justify-end gap-1"
                onMouseEnter={e => {
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  setHovered({ dateStr: `${m.year}-${String(m.monthIdx + 1).padStart(2, '0')}-01`, displayTitle: `${m.year}年${m.monthIdx + 1}月`, isActive: m.active > 0, intensity: m.active > 0 ? Math.max(1, Math.min(4, Math.round((m.active / maxActive) * 4))) : 0, tokens: { total: m.active, input: 0, output: 0 }, x: rect.left + rect.width / 2, y: rect.top, cellBottom: rect.bottom });
                }}>
                <span className="text-[10px] font-mono text-[var(--text-muted)] leading-none">{m.active > 0 ? `${m.active}` : ''}</span>
                <div className="w-full rounded-t transition-all"
                  style={{ height: `${barPx}px`, backgroundColor: barColor, opacity: m.isCurrent ? 1 : 0.7 }} />
                <span className={`text-[10px] font-mono leading-none ${m.isCurrent ? 'text-[var(--text)] font-bold' : 'text-[var(--text-muted)]'}`}>{m.label}</span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] text-[var(--text-muted)] pt-2 border-t border-[var(--border)]">
          <span>近 12 个月每月活跃天数</span>
          <span>共 <strong className="text-emerald-400 font-bold">{totalActive}</strong> 天</span>
        </div>
      </div>
    );
  };

  // ========== MONTH-DAYS (current month, big aligned cells) ==========
  const renderMonthDays = () => {
    const y = today.getFullYear(), m = today.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const firstDayOfWeek = new Date(y, m, 1).getDay();
    const firstDayMonday = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    const cells: { day: number | null; dateStr: string; isActive: boolean; isToday: boolean }[] = [];
    for (let i = 0; i < firstDayMonday; i++) cells.push({ day: null, dateStr: '', isActive: false, isToday: false });
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateStr: ds, isActive: activeSet.has(ds), isToday: d === today.getDate() });
    }
    const activeCount = cells.filter(c => c.day !== null && c.isActive).length;
    const weekDays = ['一', '二', '三', '四', '五', '六', '日'];

    return (
      <div onMouseLeave={() => setHovered(null)}>
        <div className="h-[18px] mb-2 flex items-center">
          <span className="text-[11px] font-mono text-[var(--text-muted)]">{today.getFullYear()}年{today.getMonth() + 1}月</span>
        </div>
        <div className="w-fit">
          <div className="grid grid-cols-7 gap-1.5 mb-1">
            {weekDays.map((wd, i) => (
              <span key={i} className="text-[10px] font-mono text-[var(--text-muted)] w-9 h-5 text-center leading-5">{wd}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell, i) => {
              if (cell.day === null) return <div key={`empty-${i}`} className="w-9 h-9" />;
              return (
                <div key={cell.dateStr}
                  onMouseEnter={e => showTooltip(e, cell.dateStr, cell.isActive)}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center text-[12px] font-mono
                    ${cellClass(cell.dateStr, cell.isActive)}
                    ${cell.isToday ? 'ring-2 ring-[var(--text)]' : ''}`}>
                  {cell.day}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex justify-between text-[10px] text-[var(--text-muted)] pt-2 border-t border-[var(--border)]">
          <span>{today.toLocaleDateString('zh-CN', { month: 'long' })}</span>
          <span>本月活跃 <strong className="text-emerald-400 font-bold">{activeCount}</strong> / {daysInMonth} 天</span>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-4 space-y-3 shadow-md flex-shrink-0">
      {renderTooltip()}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm">🔥</span>
          <h4 className="text-xs font-bold text-[var(--text)]">{title}</h4>
        </div>
        <div className="flex bg-[var(--bg-input)] border border-[var(--border)] rounded-lg p-0.5 gap-0.5">
          {([['year-days', '年/天'], ['year-months', '年/月'], ['month-days', '月/天']] as [CalendarDimension, string][]).map(([key, label]) => (
            <button key={key} onClick={() => setDimension(key)}
              className={`px-2 py-0.5 text-[10px] font-medium rounded-md transition-all ${dimension === key ? 'bg-emerald-500 text-white shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {dimension === 'year-days' && renderYearDays()}
      {dimension === 'year-months' && renderYearMonths()}
      {dimension === 'month-days' && renderMonthDays()}
    </div>
  );
};
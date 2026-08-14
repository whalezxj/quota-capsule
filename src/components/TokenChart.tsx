import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { TokenUsagePoint } from '../types/quota';
import { OpenAiLogo } from './OfficialLogos';

interface TokenChartProps {
  data: TokenUsagePoint[];
  title?: string;
}

export const TokenChart: React.FC<TokenChartProps> = ({
  data,
  title = 'OpenAI Codex Token 消耗趋势 (近30天)',
}) => {
  const formattedData = data.map((d) => ({
    ...d,
    displayDate: d.date.substring(5), // "08-13"
    displayTotal: (d.totalTokens / 1000).toFixed(1) + 'k',
    displayInput: (d.inputTokens / 1000).toFixed(1) + 'k',
    displayOutput: (d.outputTokens / 1000).toFixed(1) + 'k',
    displayReasoning: (d.reasoningTokens / 1000).toFixed(1) + 'k',
  }));

  if (formattedData.length === 0) {
    return (
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-8 text-center text-[var(--text-muted)] text-xs">
        暂无 Token 消耗数据
      </div>
    );
  }

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-4 shadow-md space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <OpenAiLogo className="w-4 h-4 text-emerald-400" />
          <h4 className="text-xs font-bold text-[var(--text)]">{title}</h4>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
            Codex 日志解析
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-[var(--text-secondary)]">Total</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-400"></span>
            <span className="text-[var(--text-secondary)]">Input</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
            <span className="text-[var(--text-secondary)]">Reasoning</span>
          </span>
        </div>
      </div>

      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={formattedData} margin={{ top: 12, right: 12, left: 8, bottom: 4 }}>
            <defs>
              <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorInput" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
            <XAxis dataKey="displayDate" stroke="#64748b" fontSize={10} tickLine={false} />
            <YAxis
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(v) =>
                v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : `${(v / 1000).toFixed(0)}k`
              }
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border)',
                borderRadius: '8px',
                fontSize: '12px',
                color: 'var(--text)',
              }}
              formatter={(value: unknown, name: unknown) => {
                const val = typeof value === 'number' ? value : 0;
                const formatted = val.toLocaleString();
                if (name === 'totalTokens') return [formatted, '总 Token'];
                if (name === 'inputTokens') return [formatted, '输入 Token'];
                if (name === 'outputTokens') return [formatted, '输出 Token'];
                if (name === 'reasoningTokens') return [formatted, '推理 Token'];
                return [formatted, String(name)];
              }}
              labelFormatter={(label) => `日期: ${label}`}
            />
            <Area
              type="monotone"
              dataKey="totalTokens"
              stroke="#10b981"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#colorTotal)"
            />
            <Area
              type="monotone"
              dataKey="inputTokens"
              stroke="#38bdf8"
              strokeWidth={1.5}
              fillOpacity={1}
              fill="url(#colorInput)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { QuotaSnapshot, EdgeState } from './types/quota';
import { CapsuleWidget } from './components/CapsuleWidget';
import { DashboardPanel } from './components/DashboardPanel';
import { ConcentricDock } from './components/ConcentricDock';
import { ThemeProvider } from './contexts/ThemeContext';

const defaultSnapshot: QuotaSnapshot = {
  codex: {
    planType: 'plus',
    remainingPercent: 97,
    usedPercent: 3,
    resetsAt: null,
    resetCountdown: '计算中...',
    tokenHistory: [],
    activeDates: [],
    totalSessions: 0,
    lastUpdated: new Date().toISOString(),
    status: 'loading',
  },
  gemini: {
    planName: 'Antigravity (Google AI)',
    weeklyRemainingPercent: 96.2,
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
  },
};

const AppInner: React.FC = () => {
  const [snapshot, setSnapshot] = useState<QuotaSnapshot>(defaultSnapshot);
  const [isExpanded, setIsExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [edgeState, setEdgeState] = useState<EdgeState>({
    isSnapped: false,
    edge: null,
    isHidden: false,
  });

  const fetchQuota = async () => {
    if (loading) return;
    setLoading(true);
    try {
      if (window.electronAPI?.getQuotaData) {
        const data = await window.electronAPI.getQuotaData();
        setSnapshot(data);
      }
    } catch (err) {
      console.error('Error fetching quota:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuota();
    if (window.electronAPI?.onQuotaUpdate) {
      const unsub1 = window.electronAPI.onQuotaUpdate(setSnapshot);
      const unsub2 = window.electronAPI?.onEdgeStateChange?.(setEdgeState);
      // Sync renderer state when expand/collapse is driven from main (e.g. tray menu)
      const unsub3 = window.electronAPI?.onToggleExpandState?.(setIsExpanded);
      return () => { unsub1(); unsub2?.(); unsub3?.(); };
    }
  }, []);

  const handleToggleExpand = () => {
    const next = !isExpanded;
    setIsExpanded(next);
    window.electronAPI?.toggleExpand(next);
  };

  if (edgeState.isHidden && !isExpanded) {
    return (
      <div className="w-full h-full bg-transparent drag-region select-none">
        <ConcentricDock
          codexPercent={snapshot.codex.remainingPercent}
          geminiPercent={snapshot.gemini.weeklyRemainingPercent}
          edge={edgeState.edge || 'right'}
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-hidden p-0 m-0 select-none font-sans">
      {isExpanded ? (
        <DashboardPanel
          snapshot={snapshot}
          onCollapse={handleToggleExpand}
          onRefresh={fetchQuota}
          loading={loading}
        />
      ) : (
        <CapsuleWidget
          codex={snapshot.codex}
          gemini={snapshot.gemini}
          isExpanded={isExpanded}
          onToggleExpand={handleToggleExpand}
          onRefresh={fetchQuota}
          loading={loading}
        />
      )}
    </div>
  );
};

const App: React.FC = () => (
  <ThemeProvider>
    <AppInner />
  </ThemeProvider>
);

export default App;
import React from 'react';
import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthGate } from './components/AuthGate';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { StudyView } from './components/StudyView';
import { DrillView } from './components/DrillView';
import { NotebookView } from './components/NotebookView';
import { SettingsModal } from './components/SettingsModal';
import { AiAssistantPanel } from './components/AiAssistantPanel';

const Shell: React.FC = () => {
  const { currentUser, authLoading, activeTab, selectedUid, drillActiveUid, questionMap } = useApp();

  if (authLoading && !currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] text-zinc-500 dark:bg-[#09090b] dark:text-zinc-400">
        <div className="flex items-center gap-2 text-xs font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          正在同步云端账号…
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthGate />;
  }

  const contextQuestion =
    activeTab === 'drill' && drillActiveUid
      ? questionMap.get(drillActiveUid) || null
      : activeTab === 'study'
      ? questionMap.get(selectedUid) || null
      : null;

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-900 dark:bg-[#09090b] dark:text-zinc-100">
      <Navbar />
      <div>
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'study' && <StudyView />}
        {activeTab === 'drill' && <DrillView />}
        {activeTab === 'notebook' && <NotebookView />}
      </div>
      <AiAssistantPanel activeQuestion={contextQuestion} />
      <SettingsModal />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
};

export default App;

import React from 'react';
import { Layout } from './components/Layout';
import { useAlerts } from './hooks/useAlerts';
import { useMonitor } from './hooks/useMonitor';
import { Dashboard } from './pages/Dashboard';
import { ExportPage } from './pages/ExportPage';
import { GuidePage } from './pages/GuidePage';
import { pages } from './shared';

export function App() {
  const page = pages.some(item => item.href === location.pathname) ? location.pathname : '/';
  const alerts = useAlerts();
  const monitor = useMonitor(alerts.alertOutage);
  return <Layout page={page} connection={monitor.connection}>{page === '/export.html' ? <ExportPage {...monitor} /> : page === '/guide.html' ? <GuidePage /> : <Dashboard {...monitor} alerts={alerts} />}</Layout>;
}

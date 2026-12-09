import React from 'react';
import { Link, Redirect, Route, Switch } from 'wouter';
import { Layout } from './components/Layout';
import { useAlerts } from './hooks/useAlerts';
import { useMonitor } from './hooks/useMonitor';
import { Dashboard } from './pages/Dashboard';
import { ExportPage } from './pages/ExportPage';
import { GuidePage } from './pages/GuidePage';

function LegacyRedirect({ to }) {
  return <Redirect to={`${to}${window.location.search}${window.location.hash}`} replace />;
}

export function App() {
  const alerts = useAlerts();
  const monitor = useMonitor(alerts.alertOutage);
  return <Layout connection={monitor.connection}>
    <Switch>
      <Route path="/"><Dashboard {...monitor} alerts={alerts} /></Route>
      <Route path="/export"><ExportPage {...monitor} /></Route>
      <Route path="/guide"><GuidePage /></Route>
      <Route path={/^\/export\.html\/?$/i}><LegacyRedirect to="/export" /></Route>
      <Route path={/^\/guide\.html\/?$/i}><LegacyRedirect to="/guide" /></Route>
      <Route><div className="page-heading"><div><h1>Page introuvable</h1><Link className="button-primary" href="/">Retour au moniteur</Link></div></div></Route>
    </Switch>
  </Layout>;
}

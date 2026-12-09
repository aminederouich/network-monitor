import React from 'react';
import { pages } from '../shared';

export function Layout({ page, connection, children }) {
  return <div className="app-shell">
    <main className="main">
      <div className="topbar">
        <nav className="top-navigation" aria-label="Navigation principale">
          {pages.filter(item => item.href !== '/export.html').map(item => <a key={item.href} href={item.href} aria-current={page === item.href ? 'page' : undefined}>{item.label}</a>)}
        </nav>
        <span className={`connection ${connection}`}><i />{connection === 'connected' ? 'Serveur connecté' : connection === 'connecting' ? 'Connexion au serveur' : 'Serveur déconnecté'}</span>
      </div>
      {children}
      <footer>Pulse Network Monitor <span>•</span> Surveillance locale en temps réel</footer>
    </main>
  </div>;
}

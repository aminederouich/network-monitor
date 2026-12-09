import React from 'react';
import { pages } from '../shared';

export function Layout({ page, connection, children }) {
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/"><span className="brand-mark">∿</span><span>pulse<span className="brand-dot">.</span><small>NETWORK MONITOR</small></span></a>
      <div className="side-label">ESPACE DE TRAVAIL</div>
      <nav aria-label="Navigation principale">
        {pages.map(item => <a key={item.href} href={item.href} className={page === item.href ? 'nav-item active' : 'nav-item'} aria-current={page === item.href ? 'page' : undefined}><span className="nav-icon">{item.icon}</span>{item.label}</a>)}
      </nav>
      <div className="sidebar-bottom"><span className="small-dot" /> SURVEILLANCE LOCALE <p>Vos données restent sur cet appareil.</p></div>
    </aside>
    <main className="main">
      <div className="topbar"><span>MONITEUR RÉSEAU <span className="top-separator">/</span> {pages.find(item => item.href === page)?.label.toUpperCase()}</span><span className={`connection ${connection}`}><i />{connection === 'connected' ? 'Serveur connecté' : connection === 'connecting' ? 'Connexion au serveur' : 'Serveur déconnecté'}</span></div>
      {children}
      <footer>Pulse Network Monitor <span>•</span> Surveillance locale en temps réel</footer>
    </main>
  </div>;
}

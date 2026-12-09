import React from 'react';
import { Link } from 'wouter';

export function GuidePage() {
  return <><div className="page-heading"><div><div className="eyebrow"><span /> BIEN DÉMARRER</div><h1>Guide<span>.</span></h1><p>Comprendre les mesures et utiliser Pulse.</p></div></div>
    <div className="guide-grid">
      <section className="card content-card"><div className="section-number">01 / À PROPOS</div><h2>Une vue claire de votre réseau.</h2><p>Pulse envoie des sondes ICMP à 8.8.8.8, 1.1.1.1 et 9.9.9.9. Une cible inaccessible ne signifie pas nécessairement que toute votre connexion Internet est coupée.</p><Link className="button-primary" to="/">Ouvrir le moniteur →</Link></section>
      <section className="card content-card"><div className="section-number">02 / LES INDICATEURS</div><h2>Comment lire les données ?</h2><div className="guide-list"><div><strong>Latence et perte</strong><p>La latence est le temps aller-retour. Une perte répétée peut indiquer une instabilité.</p></div><div><strong>Disponibilité et coupures</strong><p>Les indicateurs sur 24 h et 7 jours ne comptent que les mesures réellement effectuées vers 8.8.8.8. Le journal conserve les coupures après redémarrage. Le rétablissement est enregistré à la première réponse.</p></div><div><strong>Alertes</strong><p>Activez les alertes sur le tableau de bord et autorisez les notifications. Le son et les notifications nécessitent que cet onglet reste ouvert ; réactivez-les après rechargement.</p></div></div></section>
      <section className="card content-card"><div className="section-number">03 / DÉMARRAGE</div><h2>Lancer le projet</h2><p>Installez les dépendances puis démarrez le serveur Node.js. L’interface React est construite automatiquement.</p><pre className="code">npm install{'\n'}npm start</pre><p>Ouvrez ensuite <strong>http://localhost:3000</strong>. Arrêtez le serveur avec Ctrl+C.</p></section>
      <section className="card content-card"><div className="section-number">04 / DÉPANNAGE</div><h2>Besoin d’aide ?</h2><div className="guide-list"><div><strong>Serveur inaccessible</strong><p>Vérifiez que le serveur fonctionne et que le port 3000 est libre. Vous pouvez définir la variable PORT avant le lancement.</p></div><div><strong>Aucune réponse au ping</strong><p>Vérifiez votre réseau et votre pare-feu. Certaines configurations bloquent les requêtes ICMP vers la cible.</p></div><div><strong>Données absentes</strong><p>Attendez la première mesure. Les statistiques sur 24 h et 7 jours commencent à se remplir à partir de leur activation.</p></div></div></section>
    </div>
  </>;
}

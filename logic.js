// Calculs sans affichage (testés par test.js). Les montants sont en centimes.
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// La journée change à 4 h du matin.
function jourLogique(now = new Date()) {
  const d = new Date(now);
  if (d.getHours() < 4) d.setDate(d.getDate() - 1);
  return iso(d);
}

function ajouterJours(date, n) {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
}

function lundi(date) {
  const j = new Date(date + 'T12:00:00').getDay();
  return ajouterJours(date, -((j + 6) % 7));
}

const minutes = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

// debut inclus, fin exclue ; la plage peut passer minuit.
function dansPlage(now, debut, fin) {
  const t = now.getHours() * 60 + now.getMinutes(), a = minutes(debut), b = minutes(fin);
  return a <= b ? t >= a && t < b : t >= a || t < b;
}

// "12,50" -> 1250 ; null si ce n'est pas un montant.
function lireMontant(texte) {
  const s = String(texte).replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Une habitude « de la veille » se compte sur les 7 soirs qui précèdent aujourd'hui.
function score7(coches, habitude, aujourdhui) {
  const fin = habitude.quand === 'veille' ? ajouterJours(aujourdhui, -1) : aujourdhui;
  let n = 0;
  for (let i = 0; i < 7; i++) if ((coches[ajouterJours(fin, -i)] || []).includes(habitude.id)) n++;
  return n;
}

const somme = liste => liste.reduce((t, d) => t + d.montant, 0);

function resteDuMois(budgetCourant, depenses, categories, aujourdhui) {
  const travaux = new Set(categories.filter(c => c.enveloppe).map(c => c.id));
  const mois = aujourdhui.slice(0, 7);
  return budgetCourant - somme(depenses.filter(d => d.date.startsWith(mois) && !travaux.has(d.categorie)));
}

function etatEnveloppes(enveloppes, depenses, categories) {
  return enveloppes.map(e => {
    const cats = new Set(categories.filter(c => c.enveloppe === e.id).map(c => c.id));
    const depense = somme(depenses.filter(d => cats.has(d.categorie)));
    const finance = Math.max(e.finance, depense); // ce qui est dépensé est forcément financé
    return { ...e, finance, depense, restant: e.prevu - depense, aFinancer: Math.max(0, e.prevu - finance) };
  });
}

// Finance les enveloppes dans l'ordre. mois = null si déjà financé ou épargne impossible.
function simuler({ revenus, charges, courantes }, etats, aujourdhui) {
  const epargne = revenus - charges - courantes;
  let cumul = 0;
  const lignes = etats.map(e => {
    cumul += e.aFinancer;
    let mois = null;
    if (e.aFinancer > 0 && epargne > 0) {
      const [a, m] = aujourdhui.split('-').map(Number);
      const d = new Date(a, m - 1 + Math.ceil(cumul / epargne), 1);
      mois = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    }
    return { id: e.id, nom: e.nom, aFinancer: e.aFinancer, mois };
  });
  return { epargne, lignes };
}

// CSV pour Excel en français : point-virgule, virgule décimale, UTF-8 avec BOM.
function csvDepenses(depenses, categories) {
  const nom = Object.fromEntries(categories.map(c => [c.id, c.nom]));
  const cellule = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // évite qu'Excel l'exécute comme une formule
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lignes = [...depenses].sort((a, b) => a.date.localeCompare(b.date)).map(d => [
    cellule(d.date.split('-').reverse().join('/')),
    (d.montant / 100).toFixed(2).replace('.', ','),
    cellule(nom[d.categorie] || 'Autre'),
    cellule(d.note),
  ].join(';'));
  return '\ufeff' + ['Date;Montant (€);Catégorie;Note', ...lignes].join('\r\n') + '\r\n';
}

// Refuse tout fichier qui ne ressemble pas à nos données (restauration, lecture).
function verifier(d) {
  const obj = x => x && typeof x === 'object';
  const liste = (x, ok) => Array.isArray(x) && x.every(e => obj(e) && ok(e));
  const texte = x => typeof x === 'string';
  const date = x => texte(x) && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const centimes = x => Number.isInteger(x) && x >= 0;
  return obj(d) && d.app === 'tableau-de-bord' && d.v === 1
    && obj(d.reglages) && obj(d.coches) && obj(d.jour) && Array.isArray(d.jour.ecartees)
    && ['enfantsDebut', 'enfantsFin', 'chantierDebut', 'chantierArret', 'choixSoir', 'soirDebut', 'soirFin']
      .every(k => d.reglages[k] === undefined || /^\d{2}:\d{2}$/.test(d.reglages[k]))
    && ['revenus', 'charges', 'courantes'].every(k => centimes(d.reglages[k]))
    && liste(d.reglages.habitudes, h => texte(h.id) && texte(h.nom)) && d.reglages.habitudes.length <= 3
    && liste(d.projets, p => texte(p.id) && texte(p.nom) && liste(p.actions, a => texte(a.id) && texte(a.titre) && Array.isArray(a.modes)))
    && liste(d.idees, i => texte(i.id) && texte(i.texte))
    && liste(d.reussites, r => texte(r.id) && texte(r.texte) && date(r.date))
    && liste(d.depenses, x => texte(x.id) && date(x.date) && centimes(x.montant) && texte(x.categorie))
    && liste(d.categories, c => texte(c.id) && texte(c.nom))
    && liste(d.enveloppes, e => texte(e.id) && texte(e.nom) && centimes(e.prevu) && centimes(e.finance));
}

if (typeof module !== 'undefined') module.exports = {
  verifier, jourLogique,ajouterJours, lundi, dansPlage, lireMontant, score7, resteDuMois, etatEnveloppes, simuler, csvDepenses,
};

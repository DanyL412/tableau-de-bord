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

// Modes proposés selon le type de journée. La Journée spéciale est toujours possible.
const MODES_PAR_TYPE = {
  'tt-sans': ['chantier', 'garde'],
  'tt-avec': ['enfants', 'repos'],
  'ferie-sans': ['chantier', 'garde'],
  'ferie-avec': ['enfants', 'repos', 'chantier'],
};
const modesPour = type => [...MODES_PAR_TYPE[type], 'speciale'];

// Week-end ou jour férié français (lundi de Pâques, Ascension et lundi de Pentecôte compris).
function estFerie(date) {
  const j = new Date(date + 'T12:00:00').getDay();
  if (j === 0 || j === 6) return true;
  if (['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].includes(date.slice(5))) return true;
  const a = Number(date.slice(0, 4)), g = a % 19, c = Math.floor(a / 100);
  const h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30;
  const i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11));
  const l = i - (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7;
  const m = 3 + Math.floor((l + 40) / 44);
  const paques = `${a}-${pad(m)}-${pad(l + 28 - 31 * Math.floor(m / 4))}`;
  return [1, 39, 50].some(n => ajouterJours(paques, n) === date);
}

const typePour = (date, avecEnfants) => `${estFerie(date) ? 'ferie' : 'tt'}-${avecEnfants ? 'avec' : 'sans'}`;

// Numéro de semaine du calendrier (ISO : la semaine 1 contient le premier jeudi de janvier).
function semaine(date) {
  const jeudi = ajouterJours(lundi(date), 3);
  return 1 + Math.floor((Date.parse(jeudi) - Date.parse(jeudi.slice(0, 4) + '-01-01')) / (7 * 864e5));
}

// Alternance : arrivée le vendredi des semaines choisies, départ le vendredi des autres.
// On regarde le dernier vendredi passé. null si l'alternance n'est pas réglée.
function avecEnfants(date, mn, { alternance, enfantsArrivee, enfantsDepart }) {
  if (alternance !== 'paire' && alternance !== 'impaire') return null;
  // Après une semaine 53, la semaine 1 est impaire aussi : elle ne compte pas comme une deuxième arrivée de suite.
  const arrive = v => (semaine(v) % 2 === 0) === (alternance === 'paire')
    && !(alternance === 'impaire' && semaine(v) === 1 && semaine(ajouterJours(v, -7)) === 53);
  const v = ajouterJours(date, -((new Date(date + 'T12:00:00').getDay() + 2) % 7));
  if (v === date && mn < minutes(arrive(v) ? enfantsArrivee : enfantsDepart)) return arrive(ajouterJours(v, -7));
  return arrive(v);
}

// Autres journées spéciales du même mois que « date ».
const autresSpeciales = (dates, date) =>
  new Set(dates.filter(d => d !== date && d.slice(0, 7) === date.slice(0, 7))).size;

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
    && ['enfantsArrivee', 'enfantsDepart', 'enfantsDebut', 'enfantsFin', 'chantierDebut', 'chantierArret', 'choixSoir', 'soirDebut', 'soirFin']
      .every(k => d.reglages[k] === undefined || /^\d{2}:\d{2}$/.test(d.reglages[k]))
    && ['revenus', 'charges', 'courantes'].every(k => centimes(d.reglages[k]))
    && liste(d.reglages.habitudes, h => texte(h.id) && texte(h.nom)) && d.reglages.habitudes.length <= 3
    && (d.speciales === undefined || (Array.isArray(d.speciales) && d.speciales.every(date)))
    && liste(d.projets, p => texte(p.id) && texte(p.nom) && liste(p.actions, a => texte(a.id) && texte(a.titre) && Array.isArray(a.modes)))
    && liste(d.idees, i => texte(i.id) && texte(i.texte))
    && liste(d.reussites, r => texte(r.id) && texte(r.texte) && date(r.date))
    && liste(d.depenses, x => texte(x.id) && date(x.date) && centimes(x.montant) && texte(x.categorie))
    && liste(d.categories, c => texte(c.id) && texte(c.nom))
    && liste(d.enveloppes, e => texte(e.id) && texte(e.nom) && centimes(e.prevu) && centimes(e.finance));
}

if (typeof module !== 'undefined') module.exports = {
  verifier, semaine, avecEnfants, modesPour, estFerie, typePour, autresSpeciales, jourLogique, ajouterJours, lundi, dansPlage, lireMontant, score7, resteDuMois, etatEnveloppes, simuler, csvDepenses,
};

const CLE = 'tdb-donnees'; // ne jamais renommer : c'est là que vivent les données
const MODES = { enfants: 'Enfants', chantier: 'Chantier', garde: 'Garde', repos: 'Repos' };
const NOMS = { ...MODES, speciale: '✨ Journée spéciale' };
const TYPES = { 'tt-sans': 'TT sans enfants', 'tt-avec': 'TT avec enfants', 'ferie-sans': 'Férié sans enfants', 'ferie-avec': 'Férié avec enfants' };
const SPECIALES_MAX = 2; // par mois
const sansAction = mode => mode === 'garde' || mode === 'speciale';
const DUREES = { 5: '5 min', 10: '10 min', 15: '15 min', 30: 'plus de 15 min' };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const euros = c => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: c % 100 ? 2 : 0 });
const saisie = c => c ? String(c / 100).replace('.', ',') : '';
const dateFr = (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', o);
const moisFr = m => dateFr(m + '-01', { month: 'long', year: 'numeric' });
const aujourdhui = () => jourLogique();

// ---------- données ----------

// Données d'exemple : entièrement fictives (le code est publié, jamais de vraies informations ici).
function exemples() {
  const t = aujourdhui();
  const jourDuMois = n => `${t.slice(0, 8)}${String(Math.max(1, Number(t.slice(8)) - n)).padStart(2, '0')}`;
  const action = (titre, duree, modes) => ({ id: uid(), titre, duree, modes, faite: null });
  const dep = (n, montant, categorie, note) => ({ id: uid(), date: jourDuMois(n), montant, categorie, note });
  return {
    app: 'tableau-de-bord', v: 1, exemple: true, debut: t, sauvegarde: null,
    reglages: {
      revenus: 200000, charges: 100000, courantes: 70000, jourPoint: 0, theme: 'auto',
      enfantsDebut: '07:30', enfantsFin: '09:00', chantierDebut: '18:00', chantierArret: '21:30',
      alternance: 'non', enfantsArrivee: '18:00', enfantsDepart: '18:00',
      choixSoir: '21:00', soirDebut: '20:00', soirFin: '07:00',
      habitudes: [
        { id: 'ecrans', nom: 'Écrans éteints à 22 h 30', quand: 'veille' },
        { id: 'meditation', nom: 'Méditation', quand: 'veille' },
        { id: 'sport', nom: '5 minutes de sport', quand: 'jour' },
      ],
    },
    coches: {}, reussites: [], points: [], speciales: [],
    jour: { date: t, type: typePour(t, true), mode: 'repos', actionId: null, texte: null, fait: false, ecartees: [], enfants: null },
    demain: null,
    projets: [
      { id: uid(), nom: 'Rénovation', objectif: 'Une chambre terminée fin mars', actif: true, actions: [
        action('Lister les matériaux manquants', 10, ['chantier', 'repos']),
        action('Mesurer un mur', 5, ['chantier', 'repos']),
        action('Demander un devis à un artisan', 15, ['chantier', 'repos']),
      ] },
      { id: uid(), nom: 'Santé', objectif: 'Écrans éteints à l’heure 5 soirs sur 7', actif: true, actions: [
        action('Régler l’alarme de 22 h 20', 5, ['repos', 'enfants']),
        action('Prévoir 3 repas simples', 10, ['repos', 'enfants']),
      ] },
    ],
    idees: [
      { id: uid(), texte: 'Développer mon activité professionnelle' },
      { id: uid(), texte: 'Créer une formation au travail' },
    ],
    categories: [
      { id: 'courses', nom: 'Courses' }, { id: 'transport', nom: 'Transport' }, { id: 'enfants', nom: 'Enfants' },
      { id: 'maison', nom: 'Maison' }, { id: 'loisirs', nom: 'Loisirs' }, { id: 'autre', nom: 'Autre' },
      { id: 'env-urgent', nom: 'Travaux urgents', enveloppe: 'urgent' },
      { id: 'env-artisans', nom: 'Artisans', enveloppe: 'artisans' },
      { id: 'env-finitions', nom: 'Améliorations et finitions', enveloppe: 'finitions' },
    ],
    enveloppes: [
      { id: 'urgent', nom: 'Urgent', prevu: 300000, finance: 300000 },
      { id: 'artisans', nom: 'Artisans', prevu: 600000, finance: 100000 },
      { id: 'finitions', nom: 'Améliorations et finitions', prevu: 400000, finance: 0 },
    ],
    depenses: [
      dep(0, 4250, 'courses', 'Marché'), dep(1, 6000, 'transport', 'Carburant'), dep(2, 1890, 'enfants', 'Cahiers'),
      dep(4, 3500, 'loisirs', 'Cinéma'), dep(6, 12000, 'env-artisans', 'Acompte'),
    ],
  };
}

// Les champs ajoutés par une mise à jour prennent leur valeur par défaut, sans toucher au reste.
function completer(d) {
  const e = exemples();
  // Avant les types de journée, on n'avait que le mode : on en déduit le type.
  const typer = j => j && (TYPES[j.type] ? j : { ...j, type: typePour(j.date, ['enfants', 'repos'].includes(j.mode)) });
  return { ...e, ...d, jour: typer(d.jour), demain: typer(d.demain), reglages: { ...e.reglages, ...d.reglages } };
}

let ecriture = true, alerte = '';
function charger() {
  let brut = null;
  try {
    brut = localStorage.getItem(CLE);
    if (brut === null) return exemples();
    const d = JSON.parse(brut);
    if (verifier(d)) return completer(d);
    throw new Error('format');
  } catch {
    // On ne remplace jamais des données illisibles sans en garder une copie.
    try {
      if (brut === null) throw new Error('stockage');
      localStorage.setItem(`${CLE}-copie-${Date.now()}`, brut);
      alerte = 'Tes données n’ont pas pu être lues. Une copie est gardée ; tu peux restaurer une sauvegarde dans Réglages.';
    } catch {
      ecriture = false;
      alerte = 'Impossible d’enregistrer sur cet appareil (navigation privée ?). Rien ne sera gardé.';
    }
    return exemples();
  }
}

let S = charger();

function sauver() {
  if (!ecriture) return;
  try { localStorage.setItem(CLE, JSON.stringify(S)); }
  catch { toast('Enregistrement impossible. Fais une sauvegarde dans Réglages.'); }
}

// Nouvelle journée (à 4 h) : on applique le choix fait la veille au soir.
function nouvelleJournee() {
  const t = aujourdhui();
  if (S.jour.date === t) return;
  const d = S.demain && S.demain.date === t ? S.demain : null;
  if (S.demain?.mode === 'speciale' && S.demain.date <= t) S.speciales.push(S.demain.date);
  const type = (d?.manuel && d.type) || typeAuto() || d?.type || typePour(t, S.jour.type.endsWith('avec'));
  const mode = modeValide(type, d?.mode || (S.jour.mode === 'speciale' ? null : S.jour.mode));
  S.demain = null;
  S.jour = { date: t, type, manuel: !!d?.manuel, mode, actionId: d?.actionId || null, texte: d?.texte || null, fait: false, ecartees: [], enfants: null };
  sauver();
}

// Type calculé d'après le calendrier et l'alternance ; null si l'alternance n'est pas réglée.
const DEBUT_JOUR = 4 * 60;
function typeAuto(date = aujourdhui(), mn = minutesDuJour()) {
  const avec = avecEnfants(date, mn, S.reglages);
  return avec === null ? null : typePour(date, avec);
}
const minutesDuJour = (now = new Date()) => (now.getHours() < 4 ? 1440 : 0) + now.getHours() * 60 + now.getMinutes();

// Le type suit le calendrier (y compris en cours de vendredi), sauf choix à la main ce jour-là.
function suivreCalendrier() {
  const j = S.jour, type = typeAuto();
  if (!type || j.manuel || type === j.type) return;
  Object.assign(j, { type, mode: modeValide(type, j.mode) });
  sauver();
}

function noteJour(date, manuel) {
  if (S.reglages.alternance === 'non') return '';
  if (manuel) return ' · choisi à la main';
  const matin = avecEnfants(date, DEBUT_JOUR, S.reglages), soir = avecEnfants(date, 1439, S.reglages);
  return ' · automatique' + (matin === soir ? '' : soir ? `, enfants dès ${heureFr(S.reglages.enfantsArrivee)}` : `, enfants jusqu’à ${heureFr(S.reglages.enfantsDepart)}`);
}

const modeValide = (type, mode) => modesPour(type).includes(mode) ? mode : modesPour(type)[0];

// Prévient à partir de la 3e journée spéciale du mois. Vrai = on continue.
function specialeOk(date) {
  const prevues = S.demain?.mode === 'speciale' ? [S.demain.date] : [];
  const n = autresSpeciales([...S.speciales, ...prevues], date);
  return n < SPECIALES_MAX || oui(`Tu as déjà ${n} journées spéciales en ${moisFr(date.slice(0, 7))} (${SPECIALES_MAX} maximum). En ajouter une de plus quand même ?`);
}

function changerJour(type, mode) {
  const j = S.jour, change = mode !== j.mode;
  if (change && mode === 'speciale' && !specialeOk(j.date)) return;
  S.speciales = S.speciales.filter(x => x !== j.date);
  if (mode === 'speciale') S.speciales.push(j.date);
  Object.assign(j, { type, mode }, change && { actionId: null, texte: null, ecartees: [] });
  valider();
}

// Les 4 types, puis seulement les modes possibles ce jour-là.
const choixJournee = (type, mode, aType, aMode) => `<div class="choix types">${Object.entries(TYPES).map(([k, v]) =>
    `<button type="button" aria-pressed="${k === type}" data-a="${aType}" data-v="${k}">${v}</button>`).join('')}</div>
  <p class="doux">Mode</p><div class="choix">${modesPour(type).map(k =>
    `<button type="button" aria-pressed="${k === mode}" data-a="${aMode}" data-v="${k}">${NOMS[k]}</button>`).join('')}</div>`;

// ---------- actions des projets ----------

const actifs = () => S.projets.filter(p => p.actif);
const trouver = id => S.projets.flatMap(p => p.actions).find(a => a.id === id);
const projetDe = id => S.projets.find(p => p.actions.some(a => a.id === id));
const prochaine = p => p.actions.find(a => !a.faite);

// La prochaine action de chaque projet actif d'abord, puis les autres.
function candidates(mode) {
  const ouvertes = actifs().map(p => p.actions.filter(a => !a.faite && a.modes.includes(mode)));
  return [...ouvertes.map(l => l[0]).filter(Boolean), ...ouvertes.flatMap(l => l.slice(1))];
}

function actionDuJour() {
  const j = S.jour, a = j.actionId && trouver(j.actionId);
  if (j.texte) return { texte: j.texte, actionId: a ? a.id : null, geste: !!a };
  if (a && !a.faite) return { texte: a.titre, actionId: a.id };
  const p = candidates(j.mode).find(c => !j.ecartees.includes(c.id));
  return p ? { texte: p.titre, actionId: p.id, proposition: true } : null;
}

function reussite(texte, actionId) {
  S.reussites.push({ id: uid(), texte, date: aujourdhui(), actionId: actionId || null });
}

function cocherAction(a, faite) {
  a.faite = faite ? aujourdhui() : null;
  if (faite) reussite(a.titre, a.id);
  else {
    const i = S.reussites.findLastIndex(r => r.actionId === a.id);
    if (i >= 0) S.reussites.splice(i, 1);
  }
}

// ---------- écran Aujourd'hui ----------

function blocAction() {
  const j = S.jour, r = S.reglages, now = new Date();
  const calme = (titre, texte) => `<section class="carte action"><h2>${titre}</h2><p class="doux">${texte}</p></section>`;
  const ferie = j.type.startsWith('ferie');
  if (j.mode === 'speciale') return calme('✨ Journée spéciale', 'Hors programme aujourd’hui. Profites-en, rien à suivre.');
  if (j.mode === 'garde') return calme('Garde', ferie ? 'Le strict minimum, toute la journée. Rien à faire.' : 'Après le travail, le strict minimum. Rien à faire.');
  if (j.mode === 'enfants' && dansPlage(now, r.enfantsDebut, r.enfantsFin)) {
    return j.enfants
      ? calme('Bravo', `${esc(j.enfants)} : c’est noté. Le reste est libre.`)
      : `<section class="carte action"><h2>Un seul choix ce matin</h2>${['Sieste', 'Courses', 'Repas'].map(c =>
        `<button class="gros" data-a="enfants" data-v="${c}">${c}</button>`).join('')}</section>`;
  }
  if (j.fait) return calme('Bravo 🌿', 'C’est fait. Plus rien d’obligatoire.');
  const soiree = now.getHours() < 4 || dansPlage(now, r.chantierDebut, '23:59');
  if (j.mode === 'enfants' && soiree) return calme('Soirée libre', 'Rien d’obligatoire ce soir.');
  if (j.mode === 'chantier' && (now.getHours() < 4 || dansPlage(now, r.chantierArret, '23:59')))
    return calme('On s’arrête là', 'C’est l’heure d’arrêter le chantier. Tu as assez fait.');
  const a = actionDuJour();
  if (!a) return calme('Action du jour', 'Rien à proposer. C’est très bien aussi.');
  const p = a.actionId && projetDe(a.actionId);
  const sur = a.geste ? 'Premier geste' : a.proposition ? 'Proposition' : 'Action n° 1';
  const quand = j.mode === 'chantier' && !ferie && !soiree ? ` · ce soir après ${heureFr(r.chantierDebut)}` : '';
  const arret = j.mode === 'chantier' && (ferie || soiree) ? `<p class="arret">⏰ On s’arrête à ${heureFr(r.chantierArret)}</p>` : '';
  return `<section class="carte action">
    <p class="doux">${sur}${p ? ' · ' + esc(p.nom) : ''}${quand}</p>
    <h2>${esc(a.texte)}</h2>${arret}
    <button class="gros" data-a="fait">C’est fait</button>
    <div class="deux"><button data-a="tropGros">Trop gros</button><button data-a="pasAujourdhui">Pas aujourd’hui</button></div>
  </section>`;
}

const heureFr = h => esc(h).replace(/^0/, '').replace(':00', ' h').replace(':', ' h ');

function pointDu() {
  const t = aujourdhui();
  return new Date(t + 'T12:00:00').getDay() === S.reglages.jourPoint && !S.points.some(p => p.date === t);
}

function ecranAujourdhui() {
  const t = aujourdhui(), r = S.reglages, hier = ajouterJours(t, -1), now = new Date();
  const habitudes = r.habitudes.map(h => {
    const date = h.quand === 'veille' ? hier : t;
    const on = (S.coches[date] || []).includes(h.id);
    return `<button class="habitude" aria-pressed="${on}" data-a="habitude" data-id="${esc(h.id)}" data-date="${date}">
      <span class="case">${on ? '✓' : ''}</span><span>${esc(h.nom)}</span>
      <small>${h.quand === 'veille' ? 'hier soir · ' : ''}${score7(S.coches, h, t)} sur 7</small></button>`;
  }).join('');
  const derniere = S.reussites.at(-1);
  const semaine = S.reussites.filter(x => x.date >= lundi(t)).length;
  const soir = now.getHours() < 4 || dansPlage(now, r.choixSoir, '23:59');
  return `
    <div class="bande">${habitudes}</div>
    <button class="carte reussites" data-a="reussites">
      <span>⭐ ${derniere ? esc(derniere.texte) : 'Ta première réussite viendra'}</span><b>${semaine} cette semaine</b></button>
    ${blocAction()}
    <section class="carte"><p class="doux">Ma journée${noteJour(t, S.jour.manuel)}</p>
      ${choixJournee(S.jour.type, S.jour.mode, 'type', 'mode')}</section>
    ${!sansAction(S.jour.mode) && pointDu() ? '<button class="gros second" data-a="point">Point hebdo (15 min)</button>' : ''}
    <button class="gros second" data-a="dix">J’ai 10 minutes</button>
    ${soir ? (S.demain?.date === ajouterJours(t, 1)
      ? '<button class="gros second" data-a="soir">Demain est prêt · modifier</button>'
      : '<button class="gros" data-a="soir">Préparer demain</button>') : ''}`;
}

// ---------- écran Projets ----------

const ouverts = new Set(); // blocs dépliés, pour les garder ouverts après un changement

function depliant(id, titre, contenu) {
  return `<details data-id="${esc(id)}" ${ouverts.has(id) ? 'open' : ''}><summary>${titre}</summary>${contenu}</details>`;
}

function carteProjet(p) {
  const faites = p.actions.filter(a => a.faite).length, n = prochaine(p);
  const actions = p.actions.map(a => `<li class="${a.faite ? 'finie' : ''}">
    <input type="checkbox" data-coche="${esc(a.id)}" ${a.faite ? 'checked' : ''} aria-label="Fait : ${esc(a.titre)}">
    <button class="lien" data-a="editerAction" data-id="${esc(a.id)}">${esc(a.titre)}
      <small>${DUREES[a.duree] || ''} · ${a.modes.map(m => MODES[m]).join(', ')}</small></button></li>`).join('');
  return `<section class="carte">
    <div class="ligne"><h2>${esc(p.nom)}</h2><button class="petit" data-a="editerProjet" data-id="${esc(p.id)}">Modifier</button></div>
    <p class="doux">${esc(p.objectif)}</p>
    <p><b>Ensuite :</b> ${n ? esc(n.titre) : 'à choisir'}</p>
    <progress max="${p.actions.length || 1}" value="${faites}"></progress><p class="doux">${faites} sur ${p.actions.length}</p>
    ${depliant(p.id, 'Toutes les actions', `<ul>${actions}</ul><button data-a="nouvelleAction" data-id="${esc(p.id)}">+ Action</button>`)}
  </section>`;
}

function ecranProjets() {
  const pause = S.projets.filter(p => !p.actif).map(p => `<div class="carte ligne"><span>${esc(p.nom)} <small>en pause</small></span>
    <span><button class="petit" data-a="activer" data-id="${esc(p.id)}">Activer</button>
    <button class="petit" data-a="editerProjet" data-id="${esc(p.id)}">Modifier</button></span></div>`).join('');
  const idees = S.idees.map(i => `<li><span>${esc(i.texte)}</span>
    <button class="petit" data-a="enProjet" data-id="${esc(i.id)}">En projet</button>
    <button class="petit" data-a="supprimerIdee" data-id="${esc(i.id)}" aria-label="Supprimer l’idée">✕</button></li>`).join('');
  return `<h1>Projets</h1>${actifs().map(carteProjet).join('')}
    ${actifs().length < 2 ? '<button class="second gros" data-a="nouveauProjet">+ Projet</button>' : ''}
    ${pause}
    <section class="carte">${depliant('parking', `Parking à idées (${S.idees.length})`,
      `<form data-f="idee" class="ligne"><input name="texte" placeholder="Une idée…" required aria-label="Nouvelle idée"><button>Ajouter</button></form><ul>${idees}</ul>`)}</section>
    <button class="gros second" data-a="point">Point hebdo (15 min)</button>`;
}

// ---------- écran Budget ----------

const nomCategorie = id => S.categories.find(c => c.id === id)?.nom || 'Autre';
let simu = null; // curseurs : jamais enregistrés

function ligneDepense(d) {
  return `<li><button class="lien ligne" data-a="depense" data-id="${esc(d.id)}">
    <span>${esc(nomCategorie(d.categorie))}<small>${dateFr(d.date)}${d.note ? ' · ' + esc(d.note) : ''}</small></span><b>${euros(d.montant)}</b></button></li>`;
}

function resultatSimulation() {
  const { epargne, lignes } = simuler(simu || S.reglages, etatEnveloppes(S.enveloppes, S.depenses, S.categories), aujourdhui());
  const texte = l => !l.aFinancer ? 'déjà financé' : l.mois ? moisFr(l.mois) : 'pas de date';
  return `<p><b>Épargne possible : ${euros(epargne)} par mois</b></p>
    ${epargne <= 0 ? '<p>Avec ces chiffres, il ne reste rien à mettre de côté : je ne peux pas estimer de date.</p>' : ''}
    <ul>${lignes.map(l => `<li class="ligne"><span>${esc(l.nom)}</span><b>${texte(l)}</b></li>`).join('')}</ul>`;
}

function ecranBudget() {
  const r = S.reglages, reste = resteDuMois(r.courantes, S.depenses, S.categories, aujourdhui());
  const tri = [...S.depenses].sort((a, b) => b.date.localeCompare(a.date));
  const enveloppes = etatEnveloppes(S.enveloppes, S.depenses, S.categories).map(e => `<button class="carte enveloppe" data-a="enveloppe" data-id="${esc(e.id)}">
    <b>${esc(e.nom)}</b><progress max="${e.prevu || 1}" value="${e.finance}"></progress>
    <span class="grille"><span>Prévu</span><span>${euros(e.prevu)}</span><span>Déjà financé</span><span>${euros(e.finance)}</span>
    <span>Dépensé</span><span>${euros(e.depense)}</span><span>Restant</span><span>${euros(e.restant)}</span>
    <span>Reste à financer</span><span>${euros(e.aFinancer)}</span></span></button>`).join('');
  const v = simu || r;
  const curseur = (k, nom) => `<label>${nom} : <output data-o="${k}">${euros(v[k])}</output>
    <input type="range" data-simu="${k}" min="0" max="${Math.max(500000, r[k] * 2)}" step="1000" value="${v[k]}"></label>`;
  return `<h1>Budget</h1>
    <section class="carte centre"><p class="doux">Reste ce mois-ci</p><p class="grand">${euros(reste)}</p>
      <p class="doux">sur ${euros(r.courantes)} de dépenses courantes</p></section>
    <button class="gros" data-a="depense">+ Dépense</button>
    <section class="carte"><ul>${tri.slice(0, 5).map(ligneDepense).join('') || '<li class="doux">Aucune dépense.</li>'}</ul>
      ${tri.length > 5 ? depliant('toutes', 'Les autres dépenses', `<ul>${tri.slice(5).map(ligneDepense).join('')}</ul>`) : ''}</section>
    <h2>Travaux, par priorité</h2>${enveloppes}
    <section class="carte">${depliant('simu', 'Simulateur', `<p class="doux">Les curseurs ne changent pas tes vrais chiffres.</p>
      ${curseur('revenus', 'Revenus')}${curseur('charges', 'Charges fixes')}${curseur('courantes', 'Dépenses courantes')}
      <div id="resultat">${resultatSimulation()}</div><button data-a="resetSimu">Revenir à mes chiffres</button>`)}</section>
    <button class="gros second" data-a="csv">Exporter pour Excel</button>`;
}

// ---------- écran Réglages ----------

const sauvegardeAncienne = () => ajouterJours(S.sauvegarde || S.debut, 7) < aujourdhui();

function ecranReglages() {
  const r = S.reglages;
  const champ = (k, nom, type = 'time') => `<label class="ligne">${nom}
    <input ${type === 'euros' ? `inputmode="decimal" value="${saisie(r[k])}"` : `type="time" value="${esc(r[k])}"`} data-reg="${k}" data-type="${type}"></label>`;
  const select = (k, nom, options) => `<label class="ligne">${nom}<select data-reg="${k}">${options.map(([v, t]) =>
    `<option value="${v}" ${String(r[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const habitudes = r.habitudes.map(h => `<li><input value="${esc(h.nom)}" data-hab="${esc(h.id)}" aria-label="Nom de l’habitude">
    <select data-quand="${esc(h.id)}" aria-label="Quand"><option value="veille" ${h.quand === 'veille' ? 'selected' : ''}>la veille au soir</option>
    <option value="jour" ${h.quand === 'jour' ? 'selected' : ''}>aujourd’hui</option></select>
    <button class="petit" data-a="supprimerHabitude" data-id="${esc(h.id)}" aria-label="Supprimer">✕</button></li>`).join('');
  const categories = S.categories.map(c => `<li><input value="${esc(c.nom)}" data-cat="${esc(c.id)}" aria-label="Nom de la catégorie">
    ${c.enveloppe || c.id === 'autre' ? '' : `<button class="petit" data-a="supprimerCategorie" data-id="${esc(c.id)}" aria-label="Supprimer">✕</button>`}</li>`).join('');
  return `<h1>Réglages</h1>
    <section class="carte"><h2>Sauvegarde</h2>
      <p class="doux">Dernière : ${S.sauvegarde ? dateFr(S.sauvegarde, { day: 'numeric', month: 'long' }) : 'jamais'}</p>
      <button class="gros" data-a="sauvegarder">Sauvegarder mes données</button>
      <label class="bouton gros second">Restaurer<input type="file" id="fichier" accept=".json,application/json" hidden></label></section>
    <section class="carte">${depliant('argent', 'Argent (par mois)', champ('revenus', 'Revenus', 'euros') + champ('charges', 'Charges fixes', 'euros') + champ('courantes', 'Dépenses courantes', 'euros'))}</section>
    <section class="carte">${depliant('habitudes', 'Habitudes (3 maximum)', `<ul>${habitudes}</ul>${r.habitudes.length < 3 ? '<button data-a="ajouterHabitude">+ Habitude</button>' : ''}`)}</section>
    <section class="carte">${depliant('categories', 'Catégories', `<ul>${categories}</ul><button data-a="ajouterCategorie">+ Catégorie</button>`)}</section>
    <section class="carte">${depliant('alternance', 'Semaines avec enfants', select('alternance', 'Arrivée le vendredi', [['non', 'pas d’alternance'], ['paire', 'semaines paires'], ['impaire', 'semaines impaires']])
      + champ('enfantsArrivee', 'Heure d’arrivée') + champ('enfantsDepart', 'Heure de départ, le vendredi suivant'))}</section>
    <section class="carte">${depliant('heures', 'Heures', champ('enfantsDebut', 'Matin enfants, début') + champ('enfantsFin', 'Matin enfants, fin')
      + champ('chantierDebut', 'Chantier, début') + champ('chantierArret', 'Chantier, arrêt') + champ('choixSoir', 'Choix du soir dès')
      + champ('soirDebut', 'Thème sombre dès') + champ('soirFin', 'Thème clair dès'))}</section>
    <section class="carte">${select('jourPoint', 'Point hebdo le', JOURS.map((j, i) => [i, j]))}
      ${select('theme', 'Thème', [['auto', 'automatique'], ['jour', 'clair'], ['soir', 'sombre']])}</section>
    ${S.exemple ? '<button class="gros second" data-a="vider">Effacer les exemples et commencer avec mes données</button>' : ''}`;
}

// ---------- affichage ----------

const ECRANS = { aujourdhui: ecranAujourdhui, projets: ecranProjets, budget: ecranBudget, reglages: ecranReglages };
let onglet = 'aujourdhui';

function appliquerTheme() {
  const r = S.reglages;
  const theme = r.theme === 'auto' ? (dansPlage(new Date(), r.soirDebut, r.soirFin) ? 'soir' : 'jour') : r.theme;
  document.documentElement.dataset.theme = theme;
  $('meta[name=theme-color]').content = theme === 'soir' ? '#1d1a16' : '#f3eee2';
}

function afficher() {
  nouvelleJournee();
  suivreCalendrier();
  appliquerTheme();
  const rappel = sauvegardeAncienne() ? '<button class="rappel" data-a="sauvegarder">💾 Une petite sauvegarde ?</button>' : '';
  const exemple = S.exemple && onglet === 'aujourdhui' ? '<p class="doux centre">Données d’exemple</p>' : '';
  $('main').innerHTML = (alerte ? `<p class="carte">${alerte}</p>` : '') + ECRANS[onglet]() + rappel + exemple;
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.v === onglet));
}

const valider = () => { sauver(); afficher(); };

let minuterie;
function toast(texte) {
  const t = $('#toast');
  t.textContent = texte;
  t.hidden = false;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => t.hidden = true, 3500);
}

// Une seule fenêtre pour toutes les saisies.
let envoi = null;
function feuille(html, surEnvoi) {
  envoi = surEnvoi || null;
  const d = $('#feuille');
  d.innerHTML = `<form data-f="feuille">${html}<button type="button" class="gros second" data-a="fermer">Fermer</button></form>`;
  if (!d.open) d.showModal();
  d.querySelector('[autofocus]')?.focus();
}
const fermer = () => $('#feuille').close();
const OK = '<button class="gros">Enregistrer</button>';
const champTexte = (nom, label, valeur = '', attrs = 'required autofocus') =>
  `<label>${label}<input name="${nom}" value="${esc(valeur)}" ${attrs}></label>`;

// ---------- saisies ----------

function feuilleDepense(d) {
  const x = d || { montant: 0, categorie: 'courses', note: '', date: aujourdhui() };
  const cat = S.categories.some(c => c.id === x.categorie) ? x.categorie : 'autre';
  feuille(`<h2>${d ? 'Modifier la dépense' : 'Dépense'}</h2>
    ${champTexte('montant', 'Montant (€)', saisie(x.montant), 'required autofocus inputmode="decimal" autocomplete="off"')}
    <div class="choix">${S.categories.map(c => `<label class="puce"><input type="radio" name="categorie" value="${esc(c.id)}" ${c.id === cat ? 'checked' : ''}><span>${esc(c.nom)}</span></label>`).join('')}</div>
    ${champTexte('note', 'Note (facultatif)', x.note, '')}
    <label>Date<input type="date" name="date" value="${x.date}" required></label>${OK}
    ${d ? `<button type="button" class="gros second" data-a="supprimerDepense" data-id="${esc(d.id)}">Supprimer</button>` : ''}`,
  f => {
    const montant = lireMontant(f.montant);
    if (!montant) return toast('Montant non compris. Exemple : 12,50');
    const valeurs = { montant, categorie: f.categorie, note: f.note.trim(), date: f.date };
    if (d) Object.assign(d, valeurs); else S.depenses.push({ id: uid(), ...valeurs });
    fermer(); valider(); toast('Dépense notée.');
  });
}

function feuilleIdee() {
  feuille(`<h2>Idée</h2>${champTexte('texte', 'Ton idée')}${OK}`, f => {
    S.idees.push({ id: uid(), texte: f.texte.trim() });
    fermer(); valider(); toast('Au parking.');
  });
}

function feuilleReussite() {
  feuille(`<h2>Réussite</h2>${champTexte('texte', 'Qu’as-tu réussi ?')}${OK}`, f => {
    reussite(f.texte.trim());
    fermer(); valider(); toast('Bravo 🌿');
  });
}

function feuilleAction(p, a) {
  const x = a || { titre: '', duree: 10, modes: ['repos'] };
  feuille(`<h2>${a ? 'Modifier l’action' : 'Nouvelle action'}</h2>${champTexte('titre', 'Action', x.titre)}
    <label>Durée<select name="duree">${Object.entries(DUREES).map(([v, t]) => `<option value="${v}" ${+v === x.duree ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <p>Faisable en mode :</p><div class="choix">${Object.entries(MODES).map(([k, v]) =>
      `<label class="puce"><input type="checkbox" name="mode-${k}" ${x.modes.includes(k) ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>${OK}
    ${a ? `<button type="button" class="gros second" data-a="enPremier" data-id="${esc(a.id)}">En faire la prochaine</button>
      <button type="button" class="gros second" data-a="supprimerAction" data-id="${esc(a.id)}">Supprimer</button>` : ''}`,
  f => {
    const modes = Object.keys(MODES).filter(k => f['mode-' + k]);
    if (!modes.length) return toast('Choisis au moins un mode.');
    const valeurs = { titre: f.titre.trim(), duree: +f.duree, modes };
    if (a) Object.assign(a, valeurs); else p.actions.push({ id: uid(), faite: null, ...valeurs });
    fermer(); valider();
  });
}

function feuilleProjet(p, idee) {
  feuille(`<h2>${p ? 'Modifier le projet' : 'Nouveau projet'}</h2>
    ${champTexte('nom', 'Nom', p ? p.nom : idee?.texte)}
    ${champTexte('objectif', 'Objectif à 3 mois', p?.objectif, '')}
    ${p ? '' : champTexte('action', 'Première petite action', '', '')}${OK}
    ${p?.actif ? `<button type="button" class="gros second" data-a="pause" data-id="${esc(p.id)}">Mettre en pause</button>` : ''}
    ${p ? `<button type="button" class="gros second" data-a="supprimerProjet" data-id="${esc(p.id)}">Supprimer</button>` : ''}`,
  f => {
    if (p) Object.assign(p, { nom: f.nom.trim(), objectif: f.objectif.trim() });
    else {
      const actif = actifs().length < 2;
      S.projets.push({ id: uid(), nom: f.nom.trim(), objectif: f.objectif.trim(), actif,
        actions: f.action.trim() ? [{ id: uid(), titre: f.action.trim(), duree: 10, modes: ['repos'], faite: null }] : [] });
      if (idee) S.idees = S.idees.filter(i => i !== idee);
      if (!actif) toast('Créé en pause : 2 projets sont déjà actifs.');
    }
    fermer(); valider();
  });
}

function feuilleEnveloppe(e) {
  feuille(`<h2>Enveloppe</h2>${champTexte('nom', 'Nom', e.nom, 'required')}
    ${champTexte('prevu', 'Prévu (€)', saisie(e.prevu), 'inputmode="decimal"')}
    ${champTexte('finance', 'Déjà financé, dépensé compris (€)', saisie(e.finance), 'inputmode="decimal"')}${OK}`,
  f => {
    const prevu = lireMontant(f.prevu || '0'), finance = lireMontant(f.finance || '0');
    if (prevu === null || finance === null) return toast('Montant non compris.');
    Object.assign(e, { nom: f.nom.trim(), prevu, finance });
    fermer(); valider();
  });
}

function listeReussites() {
  const lignes = [...S.reussites].reverse().slice(0, 50).map(r => `<li class="ligne"><span>${esc(r.texte)}<small>${dateFr(r.date)}</small></span>
    <button type="button" class="petit" data-a="supprimerReussite" data-id="${esc(r.id)}" aria-label="Supprimer">✕</button></li>`).join('');
  feuille(`<h2>Réussites</h2><ul>${lignes || '<li class="doux">Elles arriveront.</li>'}</ul>`);
}

let rangDix = 0;
function feuilleDix() {
  const mode = S.jour.mode;
  const liste = candidates(mode).filter(a => a.duree <= 10);
  const a = !sansAction(mode) && liste[rangDix % (liste.length || 1)];
  feuille(a ? `<p class="doux">${DUREES[a.duree]}</p><h2>${esc(a.titre)}</h2>
      <button type="button" class="gros" data-a="faitDix" data-id="${esc(a.id)}">C’est fait</button>
      ${liste.length > 1 ? '<button type="button" class="gros second" data-a="autre">Une autre</button>' : ''}`
    : `<h2>${mode === 'garde' ? 'En garde' : mode === 'speciale' ? 'Journée spéciale' : 'Rien de prévu'}</h2><p>Un verre d’eau et trois respirations, c’est déjà bien.</p>`);
}

let demainChoisi = null;
// Choix du soir : type et mode de demain, puis une action parmi 3 ou écrite à la main.
function feuilleSoir(type, mode) {
  const date = ajouterJours(aujourdhui(), 1), deja = S.demain?.date === date ? S.demain : null;
  type ||= (deja?.manuel && deja.type) || typeAuto(date, DEBUT_JOUR) || deja?.type || typePour(date, S.jour.type.endsWith('avec'));
  mode = modeValide(type, mode || deja?.mode || (S.jour.mode === 'speciale' ? null : S.jour.mode));
  demainChoisi = { type, mode };
  const manuel = type !== typeAuto(date, DEBUT_JOUR);
  const props = sansAction(mode) ? [] : candidates(mode).slice(0, 3);
  feuille(`<h2>Demain</h2><p class="doux">${dateFr(date, { weekday: 'long', day: 'numeric', month: 'long' })}${noteJour(date, manuel)}</p>${choixJournee(type, mode, 'typeDemain', 'modeDemain')}
    ${props.map((a, i) => `<label class="puce large"><input type="radio" name="action" value="${esc(a.id)}" ${i ? '' : 'checked'}><span>${esc(a.titre)}</span></label>`).join('')}
    ${sansAction(mode) ? `<p>${mode === 'garde' ? 'Garde' : 'Journée spéciale'} : aucune action demandée.</p>` : champTexte('texte', 'Ou écris la tienne', '', '')}
    <button class="gros">C’est choisi</button>`,
  f => {
    const texte = (f.texte || '').trim();
    if (mode === 'speciale' && deja?.mode !== 'speciale' && !specialeOk(date)) return;
    S.demain = { date, type, manuel, mode, texte: texte || null, actionId: texte ? null : f.action || null };
    valider();
    feuille('<div class="nuit"><p>🌙</p><h2>C’est noté, bonne nuit.</h2><p>Éteins l’écran, médite 2 minutes, puis au lit.</p></div>');
  });
}

// Point hebdo : une question à la fois.
function pointHebdo() {
  const reponses = {};
  const question = (titre, contenu, suite, bouton = 'Suivant') =>
    feuille(`<p class="doux">Point hebdo</p><h2>${titre}</h2>${contenu}<button class="gros">${bouton}</button>`, suite);
  const zone = '<textarea name="t" rows="4" aria-label="Ta réponse"></textarea>';
  const avance = () => question('Qu’est-ce qui a avancé ?', zone, f => { reponses.avance = f.t; bloque(); });
  const bloque = () => question('Qu’est-ce qui a bloqué ?', zone, f => { reponses.bloque = f.t; choisir(); });
  const choisir = () => question('Tes 2 projets actifs ?', S.projets.map(p =>
    `<label class="puce large"><input type="checkbox" name="${esc(p.id)}" ${p.actif ? 'checked' : ''}><span>${esc(p.nom)}</span></label>`).join(''), f => {
    if (S.projets.filter(p => f[p.id]).length > 2) return toast('2 maximum. Décoche-en un.');
    S.projets.forEach(p => p.actif = !!f[p.id]);
    sauver(); suivante(0);
  });
  const suivante = i => {
    const p = actifs()[i];
    if (!p) return budget();
    question(`Prochaine petite action : ${esc(p.nom)} ?`,
      champTexte('t', 'Action', prochaine(p)?.titre, 'autofocus'), f => {
        const texte = f.t.trim(), n = prochaine(p);
        if (texte && texte !== n?.titre) {
          const existante = p.actions.find(a => !a.faite && a.titre === texte);
          if (existante) p.actions.splice(p.actions.indexOf(existante), 1);
          p.actions.unshift(existante || { id: uid(), titre: texte, duree: 10, modes: [...(n?.modes || ['repos'])], faite: null });
          sauver();
        }
        suivante(i + 1);
      });
  };
  const fin = versBudget => {
    S.points.push({ date: aujourdhui(), ...reponses });
    if (versBudget) onglet = 'budget';
    fermer(); valider(); toast('Point hebdo terminé. Bien joué.');
  };
  const budget = () => {
    question('Ton budget est-il à jour ?', '<button type="button" class="gros second" data-a="versBudget">Pas encore, l’ouvrir</button>', () => fin(false), 'Oui, terminé');
    A.versBudget = () => fin(true);
  };
  avance();
}

// ---------- fichiers ----------

// Sur iPhone : feuille de partage (« Enregistrer dans Fichiers ») ; sinon téléchargement.
async function donnerFichier(nom, contenu, type) {
  const file = new File([contenu], nom, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}

async function restaurer(fichier) {
  let d;
  try { d = JSON.parse(await fichier.text()); } catch { d = null; }
  if (!verifier(d)) return toast('Ce fichier n’est pas une sauvegarde du tableau de bord.');
  if (!confirm('Remplacer les données de cet appareil par cette sauvegarde ?')) return;
  try { localStorage.setItem(CLE + '-avant-restauration', JSON.stringify(S)); } catch {}
  S = completer(d);
  alerte = ''; simu = null;
  valider(); toast('Données restaurées.');
}

// ---------- appuis ----------

const oui = question => confirm(question);
const retirer = (cle, id) => S[cle] = S[cle].filter(x => x.id !== id);

const A = {
  onglet: d => { onglet = d.v; scrollTo(0, 0); afficher(); },
  plus: () => feuille(`<h2>Ajouter</h2><button type="button" class="gros" data-a="idee">💡 Idée</button>
    <button type="button" class="gros" data-a="depense">💶 Dépense</button><button type="button" class="gros" data-a="nouvelleReussite">⭐ Réussite</button>`),
  fermer,
  idee: feuilleIdee,
  nouvelleReussite: feuilleReussite,
  depense: d => feuilleDepense(S.depenses.find(x => x.id === d.id)),
  supprimerDepense: d => { if (oui('Supprimer cette dépense ?')) { retirer('depenses', d.id); fermer(); valider(); } },
  enveloppe: d => feuilleEnveloppe(S.enveloppes.find(e => e.id === d.id)),
  habitude: d => {
    const l = S.coches[d.date] || [];
    S.coches[d.date] = l.includes(d.id) ? l.filter(x => x !== d.id) : [...l, d.id];
    valider();
  },
  reussites: listeReussites,
  supprimerReussite: d => { retirer('reussites', d.id); valider(); listeReussites(); },
  type: d => { S.jour.manuel = d.v !== typeAuto(); changerJour(d.v, modeValide(d.v, S.jour.mode)); },
  mode: d => changerJour(S.jour.type, d.v),
  enfants: d => { S.jour.enfants = d.v; reussite(d.v); valider(); },
  fait: () => {
    const c = actionDuJour();
    if (!c) return;
    const a = c.actionId && !c.geste && trouver(c.actionId);
    if (a) cocherAction(a, true); else reussite(c.texte);
    S.jour.fait = true;
    valider(); toast('Bravo 🌿');
  },
  tropGros: () => {
    const c = actionDuJour();
    feuille(`<h2>Quel est le premier geste, faisable en 5 à 15 minutes ?</h2>${champTexte('t', 'Premier geste')}${OK}`, f => {
      Object.assign(S.jour, { texte: f.t.trim(), actionId: c.actionId });
      fermer(); valider();
    });
  },
  pasAujourdhui: () => {
    const c = actionDuJour();
    if (c.actionId) S.jour.ecartees.push(c.actionId);
    Object.assign(S.jour, { actionId: null, texte: null });
    valider(); toast('Rangée. Sans souci.');
  },
  dix: () => { rangDix = 0; feuilleDix(); },
  autre: () => { rangDix++; feuilleDix(); },
  faitDix: d => { cocherAction(trouver(d.id), true); fermer(); valider(); toast('Bravo 🌿'); },
  soir: () => feuilleSoir(),
  typeDemain: d => feuilleSoir(d.v, demainChoisi.mode),
  modeDemain: d => feuilleSoir(demainChoisi.type, d.v),
  point: pointHebdo,
  nouveauProjet: () => feuilleProjet(),
  editerProjet: d => feuilleProjet(S.projets.find(p => p.id === d.id)),
  enProjet: d => feuilleProjet(null, S.idees.find(i => i.id === d.id)),
  activer: d => {
    if (actifs().length >= 2) return toast('Mets d’abord un projet en pause.');
    S.projets.find(p => p.id === d.id).actif = true; valider();
  },
  pause: d => { S.projets.find(p => p.id === d.id).actif = false; fermer(); valider(); },
  supprimerProjet: d => { if (oui('Supprimer ce projet et ses actions ?')) { retirer('projets', d.id); fermer(); valider(); } },
  nouvelleAction: d => feuilleAction(S.projets.find(p => p.id === d.id)),
  editerAction: d => feuilleAction(projetDe(d.id), trouver(d.id)),
  enPremier: d => {
    const p = projetDe(d.id), a = trouver(d.id);
    p.actions = [a, ...p.actions.filter(x => x !== a)];
    fermer(); valider();
  },
  supprimerAction: d => {
    if (!oui('Supprimer cette action ?')) return;
    const p = projetDe(d.id);
    p.actions = p.actions.filter(a => a.id !== d.id);
    fermer(); valider();
  },
  supprimerIdee: d => { if (oui('Supprimer cette idée ?')) { retirer('idees', d.id); valider(); } },
  resetSimu: () => { simu = null; afficher(); },
  ajouterHabitude: () => { S.reglages.habitudes.push({ id: uid(), nom: 'Nouvelle habitude', quand: 'jour' }); valider(); },
  supprimerHabitude: d => {
    if (!oui('Supprimer cette habitude ?')) return;
    S.reglages.habitudes = S.reglages.habitudes.filter(h => h.id !== d.id); valider();
  },
  ajouterCategorie: () => { S.categories.push({ id: uid(), nom: 'Nouvelle catégorie' }); valider(); },
  supprimerCategorie: d => {
    if (!oui('Supprimer cette catégorie ? Ses dépenses passeront dans « Autre ».')) return;
    S.depenses.forEach(x => { if (x.categorie === d.id) x.categorie = 'autre'; });
    retirer('categories', d.id); valider();
  },
  csv: () => donnerFichier(`depenses-${aujourdhui()}.csv`, csvDepenses(S.depenses, S.categories), 'text/csv'),
  sauvegarder: async () => {
    const avant = S.sauvegarde;
    S.sauvegarde = aujourdhui();
    if (await donnerFichier(`tableau-de-bord-${aujourdhui()}.json`, JSON.stringify(S, null, 1), 'application/json')) { valider(); toast('Sauvegarde prête.'); }
    else S.sauvegarde = avant;
  },
  vider: () => {
    if (!oui('Effacer les exemples (projets, idées, dépenses, réussites, montants) ? Ce que tu as ajouté partira aussi.')) return;
    const e = exemples();
    S = { ...e, exemple: false, projets: [], idees: [], depenses: [], reglages: { ...S.reglages, revenus: 0, charges: 0, courantes: 0 },
      categories: S.categories, enveloppes: e.enveloppes.map(x => ({ ...x, prevu: 0, finance: 0 })) };
    simu = null;
    valider(); toast('C’est à toi. Commence par Réglages ou Projets.');
  },
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) A[b.dataset.a](b.dataset);
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  // « required » laisse passer des espaces seuls
  if ([...e.target.querySelectorAll('input[required]')].some(i => !i.value.trim())) return;
  if (e.target.dataset.f === 'idee') { S.idees.push({ id: uid(), texte: f.texte.trim() }); valider(); }
  else envoi?.(f);
});

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset, r = S.reglages;
  if (t.id === 'fichier') { if (t.files[0]) restaurer(t.files[0]); t.value = ''; return; }
  if (d.coche) cocherAction(trouver(d.coche), t.checked);
  else if (d.reg) {
    if (d.type === 'euros') {
      const v = lireMontant(t.value || '0');
      if (v === null) return toast('Montant non compris.');
      r[d.reg] = v;
    } else if (t.value) {
      // Régler l'alternance la fait suivre tout de suite, dès aujourd'hui.
      if (['alternance', 'enfantsArrivee', 'enfantsDepart'].includes(d.reg)) { S.jour.manuel = false; if (S.demain) S.demain.manuel = false; }
      r[d.reg] = d.reg === 'jourPoint' ? +t.value : t.value;
    }
  }
  else if (d.hab) r.habitudes.find(h => h.id === d.hab).nom = t.value.trim() || 'Habitude';
  else if (d.quand) r.habitudes.find(h => h.id === d.quand).quand = t.value;
  else if (d.cat) S.categories.find(c => c.id === d.cat).nom = t.value.trim() || 'Catégorie';
  else return;
  sauver();
  if (d.coche || d.reg === 'theme') afficher(); // ailleurs, ne pas casser la saisie en cours
});

document.addEventListener('input', e => {
  const k = e.target.dataset.simu;
  if (!k) return;
  const { revenus, charges, courantes } = S.reglages;
  simu ||= { revenus, charges, courantes };
  simu[k] = +e.target.value;
  $(`[data-o="${k}"]`).textContent = euros(simu[k]);
  $('#resultat').innerHTML = resultatSimulation();
});

document.addEventListener('toggle', e => {
  const id = e.target.dataset?.id;
  if (id) e.target.open ? ouverts.add(id) : ouverts.delete(id);
}, true);

// L'heure avance : on rafraîchit sans interrompre une saisie.
const rafraichir = () => {
  if ($('#feuille').open || document.activeElement?.matches('input, select, textarea')) return appliquerTheme();
  afficher();
};
setInterval(rafraichir, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) rafraichir(); });
addEventListener('storage', e => { if (e.key === CLE) { S = charger(); rafraichir(); } });

sauver();
afficher();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');

/* =====================================================================
   echange.js — EXPORTER et IMPORTER ta collection (3 formats)
   ---------------------------------------------------------------------
   Exporter : on choisit la console (PS2, Wii ou les deux) puis le format :
     .json  la sauvegarde complète (celle qu'on réimporte pour tout restaurer)
     .csv   un tableur (Excel, Google Sheets)
     .txt   une liste lisible
   Importer : le site relit ces trois formats.
     .json  RESTAURE : remplace la collection et la wishlist des consoles du fichier
     .csv / .txt  AJOUTE : les jeux du fichier sont ajoutés à ceux que tu as déjà
                  (un jeu déjà présent n'est pas ajouté en double)

   Chaque console garde ses données dans son coin du localStorage (voir
   consoles.js). Pour lire ou écrire la console qu'on n'est PAS en train
   d'afficher, on passe directement par le localStorage : lireDonnees() et
   ecrireDonnees(). Les jaquettes des jeux importés depuis un .csv/.txt (qui
   n'ont pas de nom de fichier d'image) sont retrouvées dans le catalogue par
   leur titre : voir relierAuCatalogue().

   Chargé APRÈS wishlist.js : il utilise Collection, Wishlist, etat,
   notifier(), afficherCollection()... qui sont définis avant.
   ===================================================================== */

/* ---------- Lire / écrire les données d'une console, active ou non ---------- */

function lireDonnees(id) {
  if (id === Machine.id) return { jeux: Collection.jeux, wishlist: Wishlist.items };
  const lire = nom => {
    try { return JSON.parse(localStorage.getItem(Machine.cle(nom, id))) || []; }
    catch (e) { return []; }
  };
  return { jeux: lire("collection"), wishlist: lire("wishlist") };
}

function ecrireDonnees(id, jeux, wishlist) {
  if (id === Machine.id) {
    Collection.jeux = jeux;  Collection.sauver();
    Wishlist.items = wishlist;  Wishlist.sauver();
  } else {
    // l'autre console : on passe aussi par enregistrerListe, pour que l'import parte en ligne
    enregistrerListe("collection", id, jeux);
    enregistrerListe("wishlist", id, wishlist);
  }
}

/* ---------- Le menu "Exporter" ---------- */

let porteeExport = "ps2";   // "ps2", "wii" ou "both" ; on repart de la console active à chaque ouverture

const consolesChoisies = () => porteeExport === "both" ? Object.keys(CONSOLES) : [porteeExport];

function majPorteeExport() {
  document.querySelectorAll("#portee-export [data-portee]").forEach(b =>
    b.classList.toggle("actif", b.dataset.portee === porteeExport));
}

const menuExport = $("menu-export");
function fermerMenuExport() { menuExport.hidden = true; $("btn-exporter").setAttribute("aria-expanded", "false"); }

$("btn-exporter").addEventListener("click", e => {
  e.stopPropagation();   // sinon le clic remonterait au document et refermerait aussitôt le menu
  if (menuExport.hidden) { porteeExport = Machine.id; majPorteeExport(); }
  menuExport.hidden = !menuExport.hidden;
  $("btn-exporter").setAttribute("aria-expanded", String(!menuExport.hidden));
});

menuExport.addEventListener("click", e => {
  const portee = e.target.closest("[data-portee]");
  if (portee) {                       // choix de la console : le menu reste ouvert
    e.stopPropagation();
    porteeExport = portee.dataset.portee;
    majPorteeExport();
    return;
  }
  const choix = e.target.closest("[data-export]");
  if (!choix) return;
  const ids = consolesChoisies();
  const nom = "collection-" + ids.join("-") + "-" + new Date().toISOString().slice(0, 10);
  const type = choix.dataset.export;
  if (type === "json") telecharger(exporterJson(ids), nom + ".json", "application/json");
  else if (type === "csv") telecharger(exporterCsv(ids), nom + ".csv", "text/csv;charset=utf-8");
  else telecharger(exporterTxt(ids), nom + ".txt", "text/plain;charset=utf-8");
  fermerMenuExport();
  notifier("Fichier ." + type + " téléchargé");
});
document.addEventListener("click", fermerMenuExport);
document.addEventListener("keydown", e => { if (e.key === "Escape") fermerMenuExport(); });

/* Télécharge un texte comme fichier : on fabrique un Blob (un "fichier en mémoire"), on lui donne
   une adresse temporaire avec URL.createObjectURL, et on clique sur un lien <a download> invisible. */
function telecharger(texte, nomFichier, type) {
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([texte], { type }));
  lien.download = nomFichier;
  lien.click();
  // On libère l'adresse temporaire un peu plus tard : tout de suite, certains navigateurs
  // annuleraient le téléchargement qui vient juste de commencer
  setTimeout(() => URL.revokeObjectURL(lien.href), 10000);
}

/* ---------- Les 3 exports ---------- */

// Sauvegarde : { version: 2, consoles: { ps2: { jeux, wishlist }, wii: { jeux, wishlist } } }
function exporterJson(ids) {
  const consoles = {};
  for (const id of ids) consoles[id] = lireDonnees(id);
  return JSON.stringify({ version: 2, consoles }, null, 2);
}

/* Tableur : une ligne par jeu. Détails importants :
   - le séparateur est ";" parce que l'Excel français attend un point-virgule (la virgule
     sert pour les décimales : 12,50) ;
   - le "﻿" au début (le BOM) dit à Excel que le fichier est en UTF-8, sinon les accents sont cassés ;
   - une cellule qui contient ; " ou un retour à la ligne est mise entre guillemets (et " devient ""). */
function exporterCsv(ids) {
  const avecStatut = etat.montrerStatuts;
  const cellule = v => {
    let t = v == null ? "" : String(v);
    // "Injection de formule" : Excel EXÉCUTE une cellule qui commence par = + - @ comme une formule.
    // Un titre "=HYPERLINK(...)" deviendrait un lien piégé. Une apostrophe devant force Excel à
    // l'afficher comme du texte (et notre import l'enlève à la relecture, voir lireCsvImport).
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const prix = n => n == null || n === "" ? "" : String(n).replace(".", ",");
  const lignes = [["Console", "Liste", "Titre", "Région", "Standard", "État", ...(avecStatut ? ["Statut"] : []),
                   "Prix payé (€)", "Prix max (€)", "Date d'achat", "Notes"]];
  for (const id of ids) {
    const { jeux, wishlist } = lireDonnees(id);
    const nomConsole = CONSOLES[id].nom;
    for (const j of jeux) {
      lignes.push([nomConsole, "Collection", j.titre, j.region || "", standardVideo(j.region) || "", ETATS[j.etat] || "",
                   ...(avecStatut ? [STATUTS[j.statut] || ""] : []),
                   prix(j.prix), "", j.dateAchat || "", j.notes || ""]);
    }
    for (const i of wishlist) {
      lignes.push([nomConsole, "Wishlist", i.titre, i.region || "", standardVideo(i.region) || "", "",
                   ...(avecStatut ? [""] : []),
                   "", prix(i.prixMax), "", i.note || ""]);
    }
  }
  return "﻿" + lignes.map(l => l.map(cellule).join(";")).join("\r\n");
}

// Liste texte : une section par console, avec deux listes à puces triées par titre
function exporterTxt(ids) {
  const trier = (a, b) => a.titre.localeCompare(b.titre, "fr");
  const suffixe = j => (j.region ? " (" + j.region + ")" : "");
  let t = "MA COLLECTION — " + new Date().toLocaleDateString("fr-FR") + "\r\n";
  for (const id of ids) {
    const { jeux, wishlist } = lireDonnees(id);
    t += "\r\n=== " + CONSOLES[id].nom + " ===\r\n\r\n";
    t += "Jeux possédés (" + jeux.length + ")\r\n";
    t += [...jeux].sort(trier).map(j =>
      "- " + j.titre + suffixe(j) + (ETATS[j.etat] && j.etat !== "complet" ? " — " + ETATS[j.etat] : "")).join("\r\n");
    t += "\r\n\r\nWishlist (" + wishlist.length + ")\r\n";
    t += [...wishlist].sort(trier).map(i =>
      "- " + i.titre + suffixe(i) + (i.prixMax != null ? " — max " + i.prixMax + " €" : "")).join("\r\n");
    t += "\r\n";
  }
  return t;
}

/* ---------- L'import : lire le fichier -> { ps2: {jeux, wishlist}, wii: {...} } ---------- */

/* Chaque lecteur renvoie { consoles: {id: {jeux: [], wishlist: []}}, remplace: true/false }.
   "remplace" : true pour une sauvegarde .json (on restaure), false pour une liste (on ajoute). */

function lireImport(texte, nomFichier) {
  const debut = texte.replace(/^﻿/, "").trimStart();
  if (debut.startsWith("{") || debut.startsWith("[") || /\.json$/i.test(nomFichier)) return lireJsonImport(texte);
  if (/\.csv$/i.test(nomFichier)) return lireCsvImport(texte);
  if (/\.txt$/i.test(nomFichier)) return lireTxtImport(texte);
  // extension inconnue : s'il y a des points-virgules ou des tabulations dans la 1re ligne, c'est un tableur
  return /[;\t]/.test(debut.split(/\r?\n/)[0]) ? lireCsvImport(texte) : lireTxtImport(texte);
}

// Les jeux d'une liste importée, nettoyés (voir nettoyerJeu dans collection.js)
const jeuxValides = (liste, souhait = false) => (Array.isArray(liste) ? liste : [])
  .map(j => nettoyerJeu(j, souhait))
  .filter(Boolean);

/* Chaque jeu doit avoir un id UNIQUE : deux jeux avec le même id, c'est supprimer l'un qui
   supprime l'autre, et dans la base en ligne l'un écraserait l'autre (même pour deux consoles :
   la clé de la table est (user_id, id)). On donne un nouvel id à tout jeu dont l'id est déjà pris. */
function rendreIdsUniques(liste, pris) {
  for (const j of liste) {
    if (pris.has(j.id)) j.id = nouvelId() + Math.random().toString(36).slice(2, 5);
    pris.add(j.id);
  }
}

function lireJsonImport(texte) {
  let donnees;
  try { donnees = JSON.parse(texte); }
  catch (e) { throw new Error("ce fichier .json est abîmé ou n'est pas une sauvegarde"); }
  const consoles = {};
  // estUneConsole (consoles.js) et pas CONSOLES[id] : un fichier piégé avec une console
  // "constructor" passerait le test CONSOLES[id] (ce nom existe sur tous les objets JS)
  const consoleConnue = estUneConsole;
  if (donnees && donnees.consoles && typeof donnees.consoles === "object") {   // format actuel (version 2)
    for (const id of Object.keys(donnees.consoles)) {
      if (!consoleConnue(id)) continue;
      const c = donnees.consoles[id] || {};
      // Pas de liste "wishlist" dans le fichier : on garde la tienne (null), au lieu de la vider
      consoles[id] = { jeux: jeuxValides(c.jeux), wishlist: Array.isArray(c.wishlist) ? jeuxValides(c.wishlist, true) : null };
    }
  } else if (Array.isArray(donnees)) {                        // tout premier format : un tableau, = PS2
    consoles.ps2 = { jeux: jeuxValides(donnees), wishlist: null };
  } else if (donnees && Array.isArray(donnees.jeux)) {        // format { console, jeux, wishlist }
    const id = consoleConnue(donnees.console) ? donnees.console : "ps2";
    consoles[id] = { jeux: jeuxValides(donnees.jeux), wishlist: Array.isArray(donnees.wishlist) ? jeuxValides(donnees.wishlist, true) : null };
  }
  if (!Object.keys(consoles).length) throw new Error("ce fichier n'est pas une sauvegarde valide");
  return { consoles, remplace: true };
}

/* Un lecteur de CSV : il avance caractère par caractère et sait gérer les guillemets
   (une cellule "entre guillemets" peut contenir le séparateur ou un retour à la ligne). */
function lireLignesCsv(texte, sep) {
  const lignes = [];
  let ligne = [], cellule = "", entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') { cellule += '"'; i++; }     // "" = un guillemet
      else if (c === '"') entreGuillemets = false;
      else cellule += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === sep) { ligne.push(cellule); cellule = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(cellule); cellule = "";
      lignes.push(ligne); ligne = [];
    } else cellule += c;
  }
  if (cellule !== "" || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
  return lignes.filter(l => l.some(c => c.trim() !== ""));
}

// Retrouve la clé ("loose") à partir du texte écrit ("Disque seul", "loose", "disque")
function cleParLibelle(table, texte) {
  const n = normaliser(texte || "");
  if (!n) return null;
  for (const [cle, libelle] of Object.entries(table)) {
    const l = normaliser(libelle);
    if (n === normaliser(cle) || n === l || (n.length >= 4 && l.startsWith(n))) return cle;
  }
  return null;
}

const consoleParTexte = texte => {
  const n = normaliser(texte || "");
  return Object.keys(CONSOLES).find(id => normaliser(id) === n || normaliser(CONSOLES[id].nom) === n) || null;
};

const lirePrix = t => {
  const n = parseFloat(String(t || "").replace(/[^\d,.-]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

// "14/08/2025" -> "2025-08-14" ; une date déjà au bon format ne bouge pas
const lireDate = t => {
  const s = String(t || "").trim();
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") : /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
};

function jeuDepuisChamps(c, souhait) {
  const base = { id: nouvelId(), titre: c.titre, fichier: null, region: c.region || "", ajouteLe: Date.now() };
  return nettoyerJeu(souhait
    ? { ...base, prixMax: c.prixMax ?? null, note: c.notes || "" }
    : { ...base, etat: cleParLibelle(ETATS, c.etat) || "complet", statut: cleParLibelle(STATUTS, c.statut) || "pas-commence",
        prix: c.prix ?? null, dateAchat: lireDate(c.dateAchat), notes: c.notes || "" }, souhait);
}

function lireCsvImport(texte) {
  texte = texte.replace(/^﻿/, "");
  const premiere = texte.split(/\r?\n/)[0];
  const sep = [";", "\t", ","].map(s => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = lireLignesCsv(texte, sep);
  if (lignes.length < 2) throw new Error("ce tableur est vide");

  // On repère les colonnes par leur nom (sans tenir compte des accents ni des majuscules)
  const colonne = (...noms) => lignes[0].findIndex(h => noms.some(n => normaliser(h).startsWith(n)));
  const col = {
    console: colonne("console"), liste: colonne("liste"), titre: colonne("titre", "nom", "jeu"),
    region: colonne("region"), etat: colonne("etat"), statut: colonne("statut"),
    prix: colonne("prix paye", "prix achat", "prix"), prixMax: colonne("prix max"),
    dateAchat: colonne("date"), notes: colonne("note")
  };
  if (col.titre === -1) throw new Error("il faut une colonne « Titre » dans la première ligne du tableur");
  // (on enlève l'apostrophe que notre export met devant = + - @, voir exporterCsv)
  const val = (l, i) => i === -1 ? "" : (l[i] || "").trim().replace(/^'(?=[=+\-@])/, "");

  const consoles = {};
  for (const l of lignes.slice(1)) {
    const titre = val(l, col.titre);
    if (!titre) continue;
    const id = consoleParTexte(val(l, col.console)) || Machine.id;     // pas de colonne Console : la console affichée
    const souhait = /wish|souhait/i.test(val(l, col.liste));
    const c = {
      titre, region: val(l, col.region), etat: val(l, col.etat), statut: val(l, col.statut),
      prix: lirePrix(val(l, col.prix)), prixMax: lirePrix(val(l, col.prixMax)),
      dateAchat: val(l, col.dateAchat), notes: val(l, col.notes)
    };
    consoles[id] ??= { jeux: [], wishlist: [] };
    (souhait ? consoles[id].wishlist : consoles[id].jeux).push(jeuDepuisChamps(c, souhait));
  }
  return { consoles, remplace: false };
}

/* Fichier texte : on comprend notre propre export ("=== PS2 ===", "Jeux possédés", "Wishlist",
   puis des lignes "- Titre (Région) — détail") mais aussi une simple liste, un titre par ligne. */
function lireTxtImport(texte) {
  const consoles = {};
  let id = Machine.id, souhait = false;
  for (let brut of texte.replace(/^﻿/, "").split(/\r?\n/)) {
    let ligne = brut.trim();
    if (!ligne) continue;
    const entete = ligne.match(/^=+\s*(.+?)\s*=+$/) || ligne.match(/^MA COLLECTION\s+(\S+)/i);
    if (entete && consoleParTexte(entete[1])) { id = consoleParTexte(entete[1]); souhait = false; continue; }
    if (/^MA COLLECTION/i.test(ligne)) continue;
    if (/^wishlist\b/i.test(ligne) && !/^[-*•]/.test(ligne)) { souhait = true; continue; }
    if (/^(jeux|collection)\b.*\(\d+\)\s*$/i.test(ligne) && !/^[-*•]/.test(ligne)) { souhait = false; continue; }

    ligne = ligne.replace(/^([-*•]|\d+[.)])\s*/, "");                 // enlève la puce ou la numérotation
    const coupure = ligne.lastIndexOf(" — ");
    const detail = coupure === -1 ? "" : ligne.slice(coupure + 3);
    let tete = coupure === -1 ? ligne : ligne.slice(0, coupure);
    const reg = tete.match(/\s\(([^()]+)\)$/);                         // la région est entre parenthèses, à la fin
    const region = reg ? reg[1] : "";
    if (reg) tete = tete.slice(0, reg.index);
    const prixMax = detail.match(/max\s*([\d.,]+)/i);
    const c = { titre: tete.trim(), region, etat: detail, prixMax: prixMax ? lirePrix(prixMax[1]) : null };
    if (!c.titre) continue;
    consoles[id] ??= { jeux: [], wishlist: [] };
    (souhait ? consoles[id].wishlist : consoles[id].jeux).push(jeuDepuisChamps(c, souhait));
  }
  return { consoles, remplace: false };
}

/* ---------- L'import : appliquer au site ---------- */

const pluriel = (n, mot) => n + " " + mot + (n > 1 ? "x" : "");   // "1 jeu", "3 jeux"
const cleDoublon = j => normaliser(j.titre) + "|" + normaliser(j.region || "");

function appliquerImport({ consoles, remplace }) {
  const resume = [];
  // Les ids déjà pris par les consoles que le fichier ne touche pas (une par table : collection, wishlist)
  const pris = { jeux: new Set(), wishlist: new Set() };
  for (const id of Object.keys(CONSOLES)) {
    if (consoles[id]) continue;
    const { jeux, wishlist } = lireDonnees(id);
    jeux.forEach(j => pris.jeux.add(j.id));
    wishlist.forEach(j => pris.wishlist.add(j.id));
  }
  for (const id of Object.keys(consoles)) {
    // Un ajout (.csv, .txt) garde les jeux déjà là : leurs ids sont pris aussi
    if (!remplace) {
      const actuel = lireDonnees(id);
      actuel.jeux.forEach(j => pris.jeux.add(j.id));
      actuel.wishlist.forEach(j => pris.wishlist.add(j.id));
    }
    rendreIdsUniques(consoles[id].jeux, pris.jeux);
    if (consoles[id].wishlist) rendreIdsUniques(consoles[id].wishlist, pris.wishlist);
  }
  for (const id of Object.keys(consoles)) {
    const nom = CONSOLES[id].nom;
    const nouveau = consoles[id];
    const actuel = lireDonnees(id);
    let jeux, wishlist;
    if (remplace) {
      const avant = actuel.jeux.length + actuel.wishlist.length;
      if (avant > 0 && !confirm("Remplacer ta collection " + nom + " (" + actuel.jeux.length + " jeux, " + actuel.wishlist.length +
          " en wishlist) par celle du fichier (" + nouveau.jeux.length + " jeux" +
          (nouveau.wishlist ? ", " + nouveau.wishlist.length + " en wishlist" : "") + ") ?")) {
        resume.push(nom + " : ignorée");
        continue;
      }
      jeux = nouveau.jeux;
      wishlist = nouveau.wishlist || actuel.wishlist;          // un ancien fichier n'a pas de wishlist : on garde la tienne
      resume.push(nom + " : " + pluriel(jeux.length, "jeu") + " restauré" + (jeux.length > 1 ? "s" : ""));
    } else {
      const deja = new Set(actuel.jeux.map(cleDoublon)), dejaSouhaits = new Set(actuel.wishlist.map(cleDoublon));
      const ajouts = nouveau.jeux.filter(j => !deja.has(cleDoublon(j)) && deja.add(cleDoublon(j)));
      const ajoutsS = nouveau.wishlist.filter(j => !dejaSouhaits.has(cleDoublon(j)) && dejaSouhaits.add(cleDoublon(j)));
      jeux = [...actuel.jeux, ...ajouts];
      wishlist = [...actuel.wishlist, ...ajoutsS];
      const ignores = nouveau.jeux.length + nouveau.wishlist.length - ajouts.length - ajoutsS.length;
      resume.push(nom + " : " + pluriel(ajouts.length, "jeu") + (ajoutsS.length ? " + " + ajoutsS.length + " en wishlist" : "") +
                  " ajouté" + (ajouts.length + ajoutsS.length > 1 ? "s" : "") + (ignores ? " (" + ignores + " déjà présent" + (ignores > 1 ? "s" : "") + ")" : ""));
    }
    ecrireDonnees(id, jeux, wishlist);
  }
  relierAuCatalogue();
  afficherCollection();
  rafraichirWishlist();
  notifier("Import terminé — " + resume.join(" · "));
}

/* Les jeux venus d'un .csv/.txt n'ont pas de fichier d'image. Quand le catalogue de la console
   affichée est prêt, on cherche chaque titre dedans (en normalisant : sans accents ni majuscules) pour
   retrouver la jaquette. On préfère la version de la même région. Appelée après un import et
   à chaque fin de chargement du catalogue (pour les jeux de l'autre console, importés avant). */
function relierAuCatalogue() {
  if (!Catalogue.pret) return false;
  const parCle = new Map(Catalogue.jeux.map(j => [j.cle, j]));
  let change = false;
  for (const liste of [Collection.jeux, Wishlist.items]) {
    for (const j of liste) {
      if (j.fichier) continue;
      const trouve = parCle.get(normaliser(j.titre));
      if (!trouve) continue;
      const v = trouve.versions.find(v => j.region && v.region === j.region) || trouve.versions[0];
      j.fichier = v.fichier;
      if (!j.region) j.region = v.region;
      change = true;
    }
  }
  if (change) { Collection.sauver(); Wishlist.sauver(); }
  return change;
}

/* ---------- Le bouton "Importer" ---------- */

$("input-importer").addEventListener("change", async e => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  try {
    // Le navigateur ne garde que 5 Mo environ pour tout le site : un fichier plus gros ne
    // tiendrait pas (et un fichier énorme, ou piégé, bloquerait la page en le lisant)
    if (fichier.size > 5 * 1024 * 1024) throw new Error("fichier trop gros (5 Mo au maximum)");
    appliquerImport(lireImport(await fichier.text(), fichier.name));
  } catch (err) {
    // Si l'écriture a échoué au milieu, on relit ce qui est VRAIMENT enregistré
    Collection.charger();
    Wishlist.charger();
    afficherCollection();
    rafraichirWishlist();
    notifier("Import impossible : " + err.message);
  }
  e.target.value = ""; // pour pouvoir réimporter le même fichier
});

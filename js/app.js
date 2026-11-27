/* =====================================================================
   app.js — relie tout ensemble : affichage, boutons, formulaires
   ---------------------------------------------------------------------
   C'est le "chef d'orchestre". Il utilise :
     Machine    (consoles.js)   -> la console active (PS2 ou Wii)
     Catalogue  (catalogue.js)  -> chercher un jeu de cette console
     Collection (collection.js) -> lire / enregistrer tes jeux
     creerBoitier & co (boitier.js) -> dessiner les boîtiers 3D
     (la wishlist est dans wishlist.js, chargé après ce fichier)
   ===================================================================== */

// Raccourci : $("stats") au lieu de document.getElementById("stats")
const $ = id => document.getElementById(id);

const etat = {
  vue: localStorage.getItem("suiviPs2.vue") || "jaquettes", // ou "etagere"
  montrerStatuts: localStorage.getItem("suiviPs2.montrerStatuts") !== "non",   // affiche-t-on les statuts (pas commencé, terminé…) ?
  montrerWishlist: localStorage.getItem("suiviPs2.montrerWishlist") !== "non", // les jeux recherchés sont-ils affichés ?
  nbPopulaires: 30,    // combien de jeux populaires sont affichés (30 au début, puis +20 à chaque clic sur "Afficher plus")
  souhaitsModifies: false, // vrai quand la wishlist a changé : la page sera redessinée à la fermeture de la fenêtre
  jeuOuvert: null,     // id du jeu affiché dans la fenêtre détail
  rotation: null,      // objet renvoyé par activerRotation()
  choix: null,         // jeu du catalogue choisi dans la fenêtre d'ajout
  fichierChoisi: null, // la version (région) choisie
  dernierAjout: null   // pour faire briller le jeu qu'on vient d'ajouter
};

/* =========================== AFFICHAGE =========================== */

/* Les critères de tri. Pour chacun : cle = la valeur à comparer, sens = 1 (croissant)
   ou -1 (décroissant), texte = true pour comparer des titres (avec les règles du français).
   Un jeu SANS valeur (pas de prix, pas de date connue) passe toujours en dernier. */
const prixDe = j => (j.prix === null || j.prix === undefined || j.prix === "") ? null : Number(j.prix);
const TRIS = {
  "recent":      { cle: j => j.ajouteLe,                        sens: -1 },
  "ancien":      { cle: j => j.ajouteLe,                        sens: 1 },
  "titre":       { cle: j => j.titre,                           sens: 1,  texte: true },
  "titre-inv":   { cle: j => j.titre,                           sens: -1, texte: true },
  "prix-desc":   { cle: prixDe,                                 sens: -1 },
  "prix-asc":    { cle: prixDe,                                 sens: 1 },
  "sortie-desc": { cle: j => DatesSortie.de(j.titre, j.region), sens: -1 },
  "sortie-asc":  { cle: j => DatesSortie.de(j.titre, j.region), sens: 1 }
};

// Fabrique la fonction de comparaison que sort() attend : négatif = a avant b, positif = b avant a
function comparateur(tri) {
  const { cle, sens, texte } = TRIS[tri] || TRIS.recent;
  return (a, b) => {
    const x = cle(a), y = cle(b);
    if (x == null || y == null) {
      if (x != null) return -1;                       // seul a a une valeur : a d'abord
      if (y != null) return 1;
      return a.titre.localeCompare(b.titre, "fr");    // aucun des deux : par titre
    }
    const c = texte ? x.localeCompare(y, "fr") : (x < y ? -1 : x > y ? 1 : 0);
    return c * sens || a.titre.localeCompare(b.titre, "fr");   // égalité : par titre
  };
}

function afficherCollection() {
  const texte = normaliser($("filtre-texte").value);
  const statut = etat.montrerStatuts ? $("filtre-statut").value : "";   // statuts désactivés : pas de filtre par statut
  const tri = $("tri").value;
  etat.souhaitsModifies = false;
  apercuEtagere.cacher();   // si la page est redessinée, la tranche survolée disparaît : on cache sa bulle

  // Le texte peut être dans le titre OU correspondre à un mot-clé (voir mots-cles.js) :
  // "catch" retrouve ton WWE SmackDown vs. Raw. Le même test sert pour les jeux
  // possédés et pour ceux de la wishlist.
  const motsTapes = texte.split(" ");
  const correspond = j => !texte || normaliser(j.titre).includes(texte) ||
    motsTapes.every(m => (" " + normaliser(j.titre)).includes(" " + m) || MotsCles.contient(MotsCles.de(j.titre), m));

  // 1) Filtrer, 2) Trier (on trie une copie pour ne pas changer l'ordre enregistré)
  const jeux = Collection.jeux.filter(j => correspond(j) && (!statut || j.statut === statut)).sort(comparateur(tri));

  // 3) Les jeux de la wishlist, à la suite et grisés. On les cache si l'option est
  //    décochée, ou si un statut est choisi (un jeu qu'on n'a pas n'a pas de statut).
  //    "typeof Wishlist" : au tout premier affichage, wishlist.js n'est pas encore chargé.
  const souhaits = (etat.montrerWishlist && !statut && typeof Wishlist !== "undefined")
    ? Wishlist.items.filter(correspond).sort(comparateur(tri))
    : [];

  // 4) Afficher
  const conteneur = $("collection");
  conteneur.innerHTML = "";
  conteneur.className = "collection collection--" + etat.vue;

  const tous = [...jeux.map(jeu => ({ jeu, souhait: false })), ...souhaits.map(jeu => ({ jeu, souhait: true }))];
  tous.forEach(({ jeu, souhait }, i) => {
    const el = etat.vue === "etagere" ? creerTranche(jeu, souhait) : creerCarte(jeu, souhait);
    el.style.setProperty("--i", Math.min(i, 20)); // décalage de l'animation d'apparition
    if (!souhait && jeu.id === etat.dernierAjout) el.classList.add("nouveau");
    // Un jeu de la wishlist ouvre la fenêtre wishlist (où on peut le marquer "Trouvé !")
    el.addEventListener("click", () => souhait ? ouvrirWishlist() : ouvrirDetail(jeu.id));
    conteneur.appendChild(el);
  });
  etat.dernierAjout = null;

  // Messages si rien à afficher
  const rienPossede = Collection.jeux.length === 0;
  $("vide").hidden = !rienPossede || souhaits.length > 0;
  if (!rienPossede && tous.length === 0) {
    conteneur.innerHTML = `<p class="aucun">Aucun jeu ne correspond à ce filtre.</p>`;
  }
  afficherStats();
}

// Vue "Jaquettes" : un boîtier 3D qui penche au survol.
// souhait = true : c'est un jeu de la wishlist (on ne l'a pas encore) -> grisé.
function creerCarte(jeu, souhait = false) {
  const carte = document.createElement("button");
  carte.className = "carte" + (souhait ? " carte--souhait" : "");
  if (souhait) carte.title = "Dans ta wishlist : cliquer pour ouvrir la liste";
  const boitier = creerBoitier(jeu);
  carte.appendChild(boitier);
  const pastille = souhait
    ? `<span class="pastille pastille--souhait">★ Wishlist</span>${jeu.prixMax != null ? " max " + esc(jeu.prixMax) + " €" : ""}`
    : `${etat.montrerStatuts ? `<span class="pastille pastille--${esc(jeu.statut)}">${esc(STATUTS[jeu.statut] || "")}</span>` : ""}
       <span title="${esc(explicationStandard(jeu.region))}">${esc(standardVideo(jeu.region))}</span>`;
  carte.insertAdjacentHTML("beforeend", `
    <span class="carte__titre">${esc(jeu.titre)}</span>
    <span class="carte__meta">${pastille}</span>`);
  activerInclinaison(carte, boitier);
  return carte;
}

// Vue "Étagère" : seulement la tranche, comme sur un vrai meuble
function creerTranche(jeu, souhait = false) {
  const tranche = document.createElement("button");
  tranche.className = "tranche-seule" + (souhait ? " tranche-seule--souhait" : "");
  // Pas d'attribut title : la bulle d'aperçu (apercuEtagere) montre déjà le titre au survol
  tranche.setAttribute("aria-label", souhait ? jeu.titre + " (dans ta wishlist)" : jeu.titre);
  tranche.style.setProperty("--teinte", teinte(jeu.titre));
  tranche.innerHTML = `
    <span class="tranche__console">${esc(Machine.cfg.sigle)}</span>
    <span class="tranche__titre">${esc(jeu.titre)}</span>`;
  // Ici on n'utilise que la couleur déjà calculée (sinon il faudrait charger
  // TOUTES les jaquettes rien que pour colorer les tranches).
  const couleur = couleurEnCache(jeu.fichier);
  if (couleur) appliquerCouleur(tranche, couleur);

  // Au survol (souris ou clavier) : la bulle avec la jaquette. L'image est chargée à ce moment-là,
  // donc seulement pour le jeu survolé. On en profite pour calculer la couleur de la tranche si
  // elle n'était pas encore connue : elle se colorera toute seule.
  const montrer = () => {
    apercuEtagere.montrer(tranche, jeu, souhait);
    if (!couleur && jeu.fichier) couleurJaquette(jeu.fichier).then(c => { if (c) appliquerCouleur(tranche, c); });
  };
  tranche.addEventListener("pointerenter", montrer);
  tranche.addEventListener("focus", montrer);
  tranche.addEventListener("pointerleave", () => apercuEtagere.cacher());
  tranche.addEventListener("blur", () => apercuEtagere.cacher());
  return tranche;
}

/* La bulle d'aperçu de la vue Étagère : UN seul élément, créé au premier survol puis
   réutilisé (on change son contenu et sa position). position: fixed veut dire "par rapport à la
   fenêtre", donc on prend la position de la tranche avec getBoundingClientRect() (qui donne
   aussi des coordonnées par rapport à la fenêtre). On la met au-dessus de la tranche, ou en
   dessous s'il n'y a pas la place, et on la garde à l'intérieur de l'écran. */
const apercuEtagere = {
  el: null,

  montrer(tranche, jeu, souhait) {
    if (!this.el) {
      this.el = document.createElement("div");
      this.el.className = "apercu-etagere";
      this.el.setAttribute("aria-hidden", "true");
      document.body.appendChild(this.el);
    }
    const standard = standardVideo(jeu.region);
    const prix = souhait ? (jeu.prixMax != null ? "max " + jeu.prixMax + " €" : "")
                         : (prixDe(jeu) != null ? prixDe(jeu) + " €" : "");
    const meta = [souhait ? "★ Wishlist" : "", standard, prix].filter(Boolean).join(" · ");
    this.el.innerHTML = `
      <span class="apercu-etagere__image">${jeu.fichier
        ? `<img src="${esc(Catalogue.urlJaquette(jeu.fichier))}" alt="">`
        : htmlJaquetteGeneree(jeu.titre)}</span>
      <div class="apercu-etagere__titre">${esc(jeu.titre)}</div>
      <div class="apercu-etagere__meta">${esc(meta)}</div>`;
    this.el.style.setProperty("--w", "156px");            // pour la jaquette inventée (elle se dimensionne avec --w)
    this.el.style.setProperty("--teinte", teinte(jeu.titre));

    const r = tranche.getBoundingClientRect();
    const L = this.el.offsetWidth, H = this.el.offsetHeight;
    let gauche = r.left + r.width / 2 - L / 2;
    gauche = Math.max(8, Math.min(window.innerWidth - L - 8, gauche));
    let haut = r.top - H - 14;                            // au-dessus de la tranche...
    if (haut < 8) haut = Math.min(r.bottom + 14, window.innerHeight - H - 8);   // ...sinon en dessous
    this.el.style.left = gauche + "px";
    this.el.style.top = haut + "px";
    this.el.classList.add("visible");
  },

  cacher() {
    if (this.el) this.el.classList.remove("visible");
  }
};

function afficherStats() {
  const jeux = Collection.jeux;
  const total = jeux.reduce((somme, j) => somme + (Number(j.prix) || 0), 0);
  const parties = [jeux.length + (jeux.length > 1 ? " jeux" : " jeu")];
  if (total) parties.push(total.toFixed(2).replace(".", ",") + " € dépensés");
  const voulus = typeof Wishlist === "undefined" ? 0 : Wishlist.items.length;
  if (voulus) parties.push(voulus + " recherché" + (voulus > 1 ? "s" : ""));
  $("stats").textContent = parties.join(" · ");
}

/* ===================== CHAMPS DE FORMULAIRE =====================
   Les mêmes champs servent pour l'ajout et pour la modification,
   donc on les fabrique avec une seule fonction. */

function options(liste, valeur) {
  return Object.entries(liste)
    .map(([cle, libelle]) => `<option value="${cle}" ${cle === valeur ? "selected" : ""}>${libelle}</option>`)
    .join("");
}

function remplirChamps(conteneur, jeu = {}) {
  conteneur.innerHTML = `
    <div class="grille-champs">
      <label class="etiquette">État
        <select class="champ" name="etat">${options(ETATS, jeu.etat || "complet")}</select>
      </label>
      <label class="etiquette">Statut
        <select class="champ" name="statut">${options(STATUTS, jeu.statut || "pas-commence")}</select>
      </label>
      <label class="etiquette">Prix payé (€)
        <input class="champ" name="prix" type="number" min="0" max="999999" step="0.01" value="${esc(jeu.prix ?? "")}">
      </label>
      <label class="etiquette">Date d'achat
        <input class="champ" name="dateAchat" type="date" value="${esc(jeu.dateAchat || "")}">
      </label>
    </div>
    <label class="etiquette">Notes
      <textarea class="champ" name="notes" rows="3" maxlength="${LIMITES.notes}" placeholder="Où tu l'as trouvé, ce qui manque…">${esc(jeu.notes || "")}</textarea>
    </label>`;
}

// Lit les champs d'un formulaire et renvoie un objet
function lireChamps(form) {
  const d = new FormData(form); // récupère tous les champs qui ont un "name"
  // On valide quand même (voir nettoyerJeu dans collection.js) : un prix de 10 000 000 € ou une
  // note de 50 000 lettres serait refusé par la base en ligne
  return {
    etat: d.get("etat"),
    statut: d.get("statut"),
    prix: prixValide(d.get("prix")),
    dateAchat: dateValide(d.get("dateAchat")),
    notes: texteValide(d.get("notes"), LIMITES.notes)
  };
}

/* ======================= FENÊTRE DÉTAIL ======================= */

function ouvrirDetail(id) {
  const jeu = Collection.trouver(id);
  if (!jeu) return;
  etat.jeuOuvert = id;

  dessinerBoitierDetail(jeu);
  $("choix-jaquette").hidden = true;
  $("detail-titre").textContent = jeu.titre;
  const sortie = DatesSortie.de(jeu.titre, jeu.region);   // null si on ne la connaît pas
  $("detail-sortie").textContent = sortie ? "Sortie : " + DatesSortie.affichable(sortie) : "";
  $("detail-sortie").hidden = !sortie;
  // Les infos d'IGDB (genres, éditeur, note…) : elles arrivent un peu après (voir igdb.js)
  afficherInfosIgdb($("detail-igdb"), jeu, () => etat.jeuOuvert === id && !$("fenetre-detail").hidden);
  remplirChamps($("detail-champs"), jeu);
  $("confirmation").hidden = true;
  ouvrirFenetre("fenetre-detail");
}

// Le grand boîtier 3D de la fiche (redessiné aussi quand on change de jaquette)
function dessinerBoitierDetail(jeu) {
  const scene = $("detail-scene");
  scene.innerHTML = "";
  const boitier = creerBoitier(jeu, true);   // true = fiche détaillée : on charge aussi l'image du dos
  boitier.classList.add("boitier--grand");
  scene.appendChild(boitier);
  etat.rotation = activerRotation(scene, boitier);
}

/* "Changer la jaquette" : le dépôt d'images a parfois une erreur (la jaquette "France" de
   Star Wars Episode III est en fait l'allemande). On propose toutes les jaquettes du même
   jeu : ses autres régions, et ses traductions (Catalogue.traductions). Choisir une
   jaquette change le champ "fichier" du jeu : la tranche et le dos suivent. */
function afficherChoixJaquette() {
  const jeu = Collection.trouver(etat.jeuOuvert);
  const zone = $("choix-jaquette");
  if (!jeu) return;
  if (!Catalogue.pret) {
    zone.innerHTML = `<p class="choix-jaquette__vide">Le catalogue est encore en cours de chargement…</p>`;
    zone.hidden = false;
    return;
  }
  const lui = Catalogue.jeux.find(j => j.titre === jeu.titre);
  const options = [];
  for (const j of [lui, ...Catalogue.traductions(jeu.titre)].filter(Boolean)) {
    for (const v of j.versions) options.push({ fichier: v.fichier, region: v.region, titre: j.titre });
  }
  if (jeu.fichier && !options.some(o => o.fichier === jeu.fichier)) {
    options.unshift({ fichier: jeu.fichier, region: jeu.region || "", titre: jeu.titre });
  }

  zone.innerHTML = `
    <div class="choix-jaquette__tete">
      <strong>Choisis une jaquette</strong>
      <button type="button" class="lien" data-fermer-choix>Fermer</button>
    </div>
    ${options.length > 1 ? "" : `<p class="choix-jaquette__vide">Pas d'autre jaquette dans le catalogue pour ce jeu.</p>`}
    <div class="choix-jaquette__liste">
      ${options.map(o => `
        <button type="button" class="choix-jaquette__option${o.fichier === jeu.fichier ? " actif" : ""}" data-fichier="${esc(o.fichier)}"
                title="${esc(o.titre + " (" + o.region + ")")}">
          <img src="${esc(Catalogue.urlJaquette(o.fichier))}" alt="" loading="lazy">
          <span>${esc(o.region)}</span>
        </button>`).join("")}
    </div>`;
  zone.hidden = false;
}

$("btn-jaquette").addEventListener("click", () => {
  if ($("choix-jaquette").hidden) afficherChoixJaquette();
  else $("choix-jaquette").hidden = true;
});
$("choix-jaquette").addEventListener("click", e => {
  if (e.target.closest("[data-fermer-choix]")) { $("choix-jaquette").hidden = true; return; }
  const option = e.target.closest("[data-fichier]");
  if (!option || !Collection.trouver(etat.jeuOuvert)) return;
  Collection.modifier(etat.jeuOuvert, { fichier: option.dataset.fichier });
  const jeu = Collection.trouver(etat.jeuOuvert);
  dessinerBoitierDetail(jeu);
  afficherChoixJaquette();   // pour montrer la nouvelle jaquette sélectionnée
  afficherCollection();
  notifier("Jaquette changée");
});

$("form-detail").addEventListener("submit", e => {
  e.preventDefault(); // sinon le navigateur recharge la page
  const jeu = Collection.trouver(etat.jeuOuvert);
  // Le jeu a pu disparaître pendant que la fiche était ouverte (supprimé sur un autre appareil,
  // puis la synchronisation est passée) : on ne plante pas, on prévient.
  if (!jeu) { fermerFenetres(); notifier("Ce jeu n'est plus dans ta collection (supprimé sur un autre appareil ?)"); return; }
  Collection.modifier(jeu.id, lireChamps(e.target));
  rafraichirDos($("detail-scene").querySelector(".boitier"), jeu);
  afficherCollection();
  notifier("Modifications enregistrées — retourne le boîtier pour voir le dos");
});

$("btn-retourner").addEventListener("click", () => etat.rotation?.retourner());

$("btn-supprimer").addEventListener("click", () => { $("confirmation").hidden = false; });
$("btn-annuler-suppr").addEventListener("click", () => { $("confirmation").hidden = true; });
$("btn-confirmer-suppr").addEventListener("click", () => {
  const jeu = Collection.trouver(etat.jeuOuvert);
  Collection.supprimer(etat.jeuOuvert);
  fermerFenetres();
  afficherCollection();
  if (jeu) notifier(jeu.titre + " retiré de ta collection");
});

/* ======================= FENÊTRE AJOUT ======================= */

function ouvrirAjout() {
  etat.nbPopulaires = 30;   // à chaque ouverture, on repart du top 30
  $("form-ajout").hidden = true;
  document.querySelector(".ajout__recherche").hidden = false;
  ouvrirFenetre("fenetre-ajout");
  $("recherche").focus();
  afficherResultats();
}

// On attend 150 ms après la dernière touche avant de chercher
// (sinon on chercherait à chaque lettre tapée très vite)
let minuterie;
$("recherche").addEventListener("input", () => {
  clearTimeout(minuterie);
  minuterie = setTimeout(afficherResultats, 150);
});

function afficherResultats() {
  const zone = $("resultats");
  const texte = $("recherche").value;
  if (!Catalogue.pret) { zone.innerHTML = ""; return; }

  // Recherche vide : on propose les jeux les plus populaires (voir populaires.js)
  if (!texte.trim()) {
    zone.innerHTML = `<h3 class="resultats__titre">Les plus populaires</h3>`;
    const populaires = Populaires.liste();
    afficherCartes(zone, populaires.slice(0, etat.nbPopulaires), true);
    ajouterBoutonPlus(zone, populaires);
    return;
  }

  const trouves = Catalogue.chercher(texte);
  if (trouves.length === 0) {
    zone.innerHTML = `<p class="aucun">Aucun jeu trouvé pour « ${esc(texte)} ».</p>`;
    return;
  }
  zone.innerHTML = "";
  afficherCartes(zone, trouves, false);
}

// Ajoute une carte cliquable par jeu dans la zone. avecRang = true : on affiche
// le numéro (#1, #2…) pour le classement des plus populaires ; premierRang sert
// quand on ajoute la suite de la liste (les 20 suivants commencent au rang 31, etc.).
// Chaque carte a une étoile ★ (visible au survol) pour mettre le jeu dans la
// wishlist sans ouvrir sa fiche. L'étoile est un bouton À CÔTÉ de la carte et
// pas dedans : en HTML, un bouton ne peut pas contenir un autre bouton.
function afficherCartes(zone, jeux, avecRang, premierRang = 0) {
  jeux.forEach((jeu, i) => {
    const v = jeu.versions[0];
    const deja = Collection.combienDe(jeu.titre);
    const boite = document.createElement("div");
    boite.className = "resultat-boite";

    const bouton = document.createElement("button");
    bouton.className = "resultat";
    bouton.innerHTML = `
      <span class="resultat__image">
        <img src="${esc(Catalogue.urlJaquette(v.fichier))}" alt="" loading="lazy">
        ${avecRang ? `<span class="resultat__rang">#${premierRang + i + 1}</span>` : ""}
        ${deja ? `<span class="resultat__deja">✓ Dans ta collection</span>` : ""}
      </span>
      <span class="resultat__titre">${esc(jeu.titre)}</span>
      <span class="resultat__meta">${jeu.versions.length} version${jeu.versions.length > 1 ? "s" : ""}</span>`;
    bouton.addEventListener("click", () => choisirJeu(jeu));

    const etoile = document.createElement("button");
    etoile.className = "resultat__wish";
    etoile.type = "button";
    const majEtoile = () => {
      const voulu = Wishlist.contient(jeu.titre);
      etoile.classList.toggle("actif", voulu);
      etoile.textContent = voulu ? "★" : "☆";
      etoile.title = voulu ? "Dans ta wishlist (cliquer pour l'enlever)" : "Ajouter à ma wishlist";
      etoile.setAttribute("aria-label", etoile.title + " : " + jeu.titre);
    };
    majEtoile();
    etoile.addEventListener("click", () => {
      const voulu = Wishlist.basculer({ titre: jeu.titre, fichier: v.fichier, region: v.region });
      majEtoile();
      afficherCompteurWishlist();   // le chiffre du bouton ★ Wishlist (défini dans wishlist.js)
      notifier(jeu.titre + (voulu ? " ajouté à ta wishlist" : " retiré de ta wishlist"));
    });

    boite.append(bouton, etoile);
    zone.appendChild(boite);
  });
}

// Le bouton "Afficher plus" en bas des jeux populaires : il ajoute 20 jeux de plus,
// jusqu'au 100e. On AJOUTE les nouvelles cartes à la suite au lieu de tout redessiner :
// comme ça la liste ne remonte pas en haut et on reste là où on était.
const PAS_POPULAIRES = 20;
function ajouterBoutonPlus(zone, populaires) {
  const affiches = Math.min(etat.nbPopulaires, populaires.length);
  if (affiches >= populaires.length) return;          // tout est affiché : plus de bouton
  const suivants = Math.min(PAS_POPULAIRES, populaires.length - affiches);
  const bouton = document.createElement("button");
  bouton.className = "btn resultats__plus";
  bouton.textContent = `Afficher ${suivants} de plus (${affiches} sur ${populaires.length})`;
  bouton.addEventListener("click", () => {
    bouton.remove();
    etat.nbPopulaires = affiches + suivants;
    afficherCartes(zone, populaires.slice(affiches, etat.nbPopulaires), true, affiches);
    ajouterBoutonPlus(zone, populaires);              // un nouveau bouton, s'il en reste
  });
  zone.appendChild(bouton);
}

// On a cliqué sur un jeu du catalogue (ou "ajout à la main" si jeu = null)
function choisirJeu(jeu) {
  etat.choix = jeu;
  etat.fichierChoisi = jeu ? jeu.versions[0].fichier : null;

  document.querySelector(".ajout__recherche").hidden = true;
  $("form-ajout").hidden = false;
  $("ajout-titre").textContent = jeu ? jeu.titre : "Ajout manuel";
  $("label-titre-manuel").hidden = !!jeu;
  $("titre-manuel").required = !jeu;
  $("titre-manuel").value = jeu ? "" : $("recherche").value;

  afficherVersions();
  remplirChamps($("ajout-champs"));

  const deja = jeu ? Collection.combienDe(jeu.titre) : 0;
  $("ajout-deja").hidden = !deja;
  $("ajout-deja").textContent = deja ? "Tu as déjà ce jeu (" + deja + " exemplaire" + (deja > 1 ? "s" : "") + "). Tu peux quand même l'ajouter si c'est un doublon." : "";
  afficherApercu();
}

// Les boutons de choix de version (Europe, France, USA…)
function afficherVersions() {
  const zone = $("ajout-versions");
  zone.innerHTML = "";
  if (!etat.choix) return;
  zone.insertAdjacentHTML("beforeend", `<p class="etiquette">Version (la jaquette change selon la région)</p>`);
  const liste = document.createElement("div");
  liste.className = "versions";
  for (const v of etat.choix.versions) {
    const puce = document.createElement("button");
    puce.type = "button";
    puce.className = "puce" + (v.fichier === etat.fichierChoisi ? " actif" : "");
    puce.textContent = v.tags.join(" · ") || v.fichier;
    puce.addEventListener("click", () => {
      etat.fichierChoisi = v.fichier;
      afficherVersions();
      afficherApercu();
    });
    liste.appendChild(puce);
  }
  zone.appendChild(liste);
}

function afficherApercu() {
  const zone = $("ajout-apercu");
  zone.innerHTML = "";
  const boitier = creerBoitier({
    titre: etat.choix ? etat.choix.titre : ($("titre-manuel").value || "Mon jeu"),
    fichier: etat.fichierChoisi
  });
  zone.appendChild(boitier);
  activerInclinaison(zone, boitier);
}
$("titre-manuel").addEventListener("input", afficherApercu);

// Depuis la fiche d'un jeu : le mettre dans la wishlist plutôt que dans la collection
$("btn-ajout-wishlist").addEventListener("click", () => {
  const titre = etat.choix ? etat.choix.titre : texteValide($("titre-manuel").value, LIMITES.titre);
  if (!titre) { $("titre-manuel").focus(); return; }
  const version = etat.choix?.versions.find(v => v.fichier === etat.fichierChoisi);
  if (Wishlist.contient(titre)) {
    notifier(titre + " est déjà dans ta wishlist");
  } else {
    Wishlist.ajouter({ titre, fichier: etat.fichierChoisi, region: version ? version.region : "" });
    afficherCompteurWishlist();
    notifier(titre + " ajouté à ta wishlist");
  }
  $("btn-retour").click();   // on revient à la recherche, pour en ajouter d'autres
});

$("btn-manuel").addEventListener("click", () => choisirJeu(null));
$("btn-retour").addEventListener("click", () => {
  $("form-ajout").hidden = true;
  document.querySelector(".ajout__recherche").hidden = false;
  afficherResultats();
});

$("form-ajout").addEventListener("submit", e => {
  e.preventDefault();
  const version = etat.choix?.versions.find(v => v.fichier === etat.fichierChoisi);
  // "required" laisse passer un titre fait seulement d'espaces : on vérifie après le nettoyage
  const titre = etat.choix ? etat.choix.titre : texteValide($("titre-manuel").value, LIMITES.titre);
  if (!titre) { $("titre-manuel").value = ""; $("titre-manuel").focus(); return; }
  const nouveau = Collection.ajouter({
    titre,
    fichier: etat.fichierChoisi,
    region: version ? version.region : "",
    ...lireChamps(e.target)   // "..." = on recopie tous les champs du formulaire ici
  });
  etat.dernierAjout = nouveau.id;
  fermerFenetres();
  $("filtre-texte").value = "";
  $("filtre-statut").value = "";
  afficherCollection();
  notifier(nouveau.titre + " ajouté à ta collection !");
});

/* ====================== FENÊTRES & DIVERS ====================== */

function ouvrirFenetre(id) {
  apercuEtagere.cacher();
  $(id).hidden = false;
  document.body.classList.add("bloque"); // empêche la page de défiler derrière
}

function fermerFenetres() {
  document.querySelectorAll(".fenetre").forEach(f => { f.hidden = true; });
  document.body.classList.remove("bloque");
  etat.rotation = null;
  if (etat.souhaitsModifies) afficherCollection();   // la wishlist a changé pendant que la fenêtre était ouverte
}

// Tout élément avec l'attribut data-fermer ferme la fenêtre
document.querySelectorAll("[data-fermer]").forEach(el => el.addEventListener("click", fermerFenetres));
document.addEventListener("keydown", e => { if (e.key === "Escape") fermerFenetres(); });

let minuterieToast;
function notifier(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(minuterieToast);
  minuterieToast = setTimeout(() => toast.classList.remove("visible"), 3000);
}

// Boutons d'ajout, filtres, choix de vue
$("btn-ajouter").addEventListener("click", ouvrirAjout);
$("btn-ajouter-vide").addEventListener("click", ouvrirAjout);
["filtre-texte", "tri"].forEach(id => $(id).addEventListener("input", afficherCollection));

// Les statuts (pas commencé, en cours, terminé, 100 %) : on peut les désactiver. La liste des
// statuts a une dernière option "Désactiver" ; quand on la choisit, la liste disparaît, les
// pastilles aussi, et un bouton "Activer les statuts" prend sa place.
$("filtre-statut").addEventListener("input", () => {
  if ($("filtre-statut").value === "__off") basculerStatuts(false);
  else afficherCollection();
});
$("btn-statuts").addEventListener("click", () => basculerStatuts(true));

function basculerStatuts(actif) {
  etat.montrerStatuts = actif;
  localStorage.setItem("suiviPs2.montrerStatuts", actif ? "oui" : "non");
  $("filtre-statut").value = "";                 // dans tous les cas on repart sans filtre
  $("filtre-statut").hidden = !actif;
  $("btn-statuts").hidden = actif;
  afficherCollection();
}
$("filtre-statut").hidden = !etat.montrerStatuts;   // état mémorisé de la dernière visite
$("btn-statuts").hidden = etat.montrerStatuts;

// Bouton "★ Wishlist" des filtres : afficher ou cacher les jeux recherchés dans la collection
function majBoutonWishlist() {
  $("filtre-wishlist").classList.toggle("actif", etat.montrerWishlist);
  $("filtre-wishlist").setAttribute("aria-pressed", etat.montrerWishlist);
}
majBoutonWishlist();
$("filtre-wishlist").addEventListener("click", () => {
  etat.montrerWishlist = !etat.montrerWishlist;
  localStorage.setItem("suiviPs2.montrerWishlist", etat.montrerWishlist ? "oui" : "non");
  majBoutonWishlist();
  afficherCollection();
});

document.querySelectorAll(".bascule__btn").forEach(btn => {
  btn.classList.toggle("actif", btn.dataset.vue === etat.vue);
  btn.addEventListener("click", () => {
    etat.vue = btn.dataset.vue;
    localStorage.setItem("suiviPs2.vue", etat.vue);
    document.querySelectorAll(".bascule__btn").forEach(b => b.classList.toggle("actif", b === btn));
    afficherCollection();
  });
});

// L'export et l'import sont dans echange.js


/* ============================ CONSOLES ============================
   Le site sert à PLUSIEURS consoles (voir consoles.js). Changer de console :
   - change la console active (Machine),
   - recharge SA collection et SA wishlist (chaque console a les siennes),
   - recharge SON catalogue de jaquettes,
   - change le thème : <html data-console="wii"> active les couleurs de la Wii
     dans style.css (:root[data-console="wii"]) et un autre fond dans fond.js. */

// Met à jour tout ce qui dépend de la console : textes, thème, logo, options du tri
function appliquerMachine() {
  const cfg = Machine.cfg;
  document.documentElement.dataset.console = cfg.id;     // le CSS et fond.js lisent cet attribut
  document.title = "RetroCollection — " + cfg.titre;
  document.querySelector(".entete h1").textContent = cfg.titre;
  $("recherche").placeholder = "Tape un titre : " + cfg.exemples + "…";
  $("wish-recherche").placeholder = "Cherche un jeu à ajouter : " + cfg.exemplesWish + "…";
  $("vide-texte").textContent = "Ajoute ton premier jeu : cherche-le parmi tous les jeux " + cfg.nom + ".";

  // Les boutons PS2 / Wii : celui de la console active est allumé
  document.querySelectorAll(".consoles__btn").forEach(btn => {
    const actif = btn.dataset.console === cfg.id;
    btn.classList.toggle("actif", actif);
    btn.setAttribute("aria-pressed", actif);
  });

  // Le tri par date de sortie n'existe que si on a les dates (PS2 seulement pour l'instant)
  document.querySelectorAll('#tri option[value^="sortie"]').forEach(o => { o.hidden = o.disabled = !cfg.avecDates; });
  if (!cfg.avecDates && $("tri").value.startsWith("sortie")) $("tri").value = "recent";

  majLogo();
  document.dispatchEvent(new Event("changement-console"));   // fond.js s'en sert pour redessiner l'image fixe
}

// Logo : si la console a un fichier de logo (img/ps2-logo.png, img/wii-logo.svg) et qu'il existe,
// il remplace le logo de secours (le carré qui tourne pour la PS2, la pastille "Wii" dessinée en CSS).
// On essaie de le charger ; onload ne se déclenche que si le fichier est bien là.
// L'adresse de l'image est donnée au CSS par une variable (--logo), voir .logo--png.
function majLogo() {
  const logo = document.querySelector(".logo");
  logo.classList.remove("logo--png");
  if (!Machine.cfg.logo) return;
  const id = Machine.id;
  const essai = new Image();
  essai.onload = () => {
    if (Machine.id !== id) return;    // on a changé de console entre-temps
    // Une adresse relative écrite dans une variable CSS se lit depuis le fichier CSS (css/style.css),
    // pas depuis la page : "img/x.png" chercherait "css/img/x.png". On donne donc l'adresse complète.
    logo.style.setProperty("--logo", `url("${new URL(Machine.cfg.logo, document.baseURI).href}")`);
    logo.classList.add("logo--png");
  };
  essai.src = Machine.cfg.logo;
}

function changerConsole(id) {
  if (!estUneConsole(id) || id === Machine.id) return;
  fermerFenetres();
  Machine.definir(id);
  appliquerMachine();
  // On repart d'une page propre : filtres vidés, recherches vidées
  $("filtre-texte").value = "";
  $("filtre-statut").value = "";
  $("recherche").value = "";
  $("wish-recherche").value = "";
  Collection.charger();
  Wishlist.charger();
  afficherCollection();
  afficherCompteurWishlist();
  rafraichirWishlist();
  chargerCatalogue();
}
document.querySelectorAll(".consoles__btn").forEach(btn =>
  btn.addEventListener("click", () => changerConsole(btn.dataset.console)));

/* =========================== DÉMARRAGE =========================== */

async function chargerCatalogue() {
  const info = $("etat-catalogue");
  const id = Machine.id;   // si on change de console pendant le chargement, on ignore le résultat
  info.textContent = "Chargement du catalogue " + Machine.cfg.nom + "…";
  afficherResultats();     // vide tant que le nouveau catalogue n'est pas là
  try {
    await Catalogue.charger();
    if (id !== Machine.id) return;
    info.textContent = Catalogue.jeux.length.toLocaleString("fr-FR") + " jeux " + Machine.cfg.nom + " dans le catalogue";
    afficherResultats();
    if (relierAuCatalogue()) afficherCollection();   // jeux importés sans jaquette (voir echange.js)
    rafraichirReco();       // la fenêtre des recommandations attendait peut-être le catalogue
    rafraichirWishlist();   // la recherche de la wishlist attendait peut-être le catalogue
  } catch (err) {
    if (id !== Machine.id) return;
    info.innerHTML = `Impossible de charger le catalogue (${esc(err.message)}). <button class="lien" id="btn-reessayer">Réessayer</button>`;
    $("btn-reessayer").addEventListener("click", chargerCatalogue);
  }
}

// Le logo se tourne un peu vers la souris (effet 3D, sans jamais faire un tour).
// --lx et --ly sont les angles que lit le CSS (.logo--png). Math.min/max
// servent à limiter l'angle : "borne" garde la valeur entre un min et un max.
const borne = (v, min, max) => Math.min(max, Math.max(min, v));
document.addEventListener("pointermove", e => {
  const logo = document.querySelector(".logo--png");
  if (!logo) return;
  const r = logo.getBoundingClientRect();
  const dx = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
  const dy = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
  logo.style.setProperty("--ly", borne(dx * 70, -25, 25) + "deg");
  logo.style.setProperty("--lx", borne(-dy * 50, -18, 18) + "deg");
});

appliquerMachine();
Collection.charger();
afficherCollection();
chargerCatalogue();

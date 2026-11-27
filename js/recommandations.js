/* =====================================================================
   recommandations.js — des jeux à découvrir, d'après ce que tu possèdes
   ---------------------------------------------------------------------
   Il n'y a pas d'intelligence artificielle ici ni de serveur : le calcul se
   fait dans ton navigateur, avec trois indices que le site connaît déjà.

   1. LA MÊME SÉRIE. "Burnout Revenge" ressemble à "Burnout 3 Takedown" parce
      que leurs titres commencent pareil. C'est l'indice le plus fort.
      (voir tokensSerie() et memeSerie())

   2. LES MOTS-CLÉS. mots-cles.js donne à chaque jeu des mots (course, combat,
      foot, horreur...). Si tu as beaucoup de jeux de course, les jeux qui ont
      le mot "course" montent. Un mot RARE compte plus qu'un mot très courant :
      c'est le principe de l'"IDF" (inverse document frequency) :
      idf = ln(nombre de jeux / nombre de jeux qui ont ce mot).

   3. LA POPULARITÉ. Les jeux du top 100 (populaires.js) reçoivent un bonus :
      à goûts égaux, on préfère un jeu culte à un jeu obscur.

   Les jeux de ta wishlist comptent comme des goûts (avec un poids de moitié),
   et on ne te propose jamais un jeu que tu as déjà ou que tu cherches déjà.

   Pour chaque jeu proposé on garde AUSSI la raison ("même série que ...",
   "proche de ...", "populaire"), pour que la suggestion ne soit pas magique.
   ===================================================================== */

// Les mots qui ne disent rien sur une série ("The Legend of ..." commence pareil pour 10 jeux)
const MOTS_VIDES = new Set(["the", "of", "a", "an", "and", "le", "la", "les", "de", "du", "des", "vs", "s"]);
const CHIFFRES_ROMAINS = /^(ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv)$/;

/* Le "nom de série" d'un titre : ses premiers mots, jusqu'au premier numéro ou sous-titre.
   "Gran Turismo 4"                -> ["gran", "turismo"]
   "Burnout 3 Takedown"            -> ["burnout"]
   "Metal Gear Solid 2: Sons of..."-> ["metal", "gear", "solid"] */
function tokensSerie(titre) {
  const avantSousTitre = titre.split(/\s[-–]\s|:/)[0];
  const mots = normaliser(avantSousTitre).split(" ").filter(Boolean);
  const serie = [];
  for (const m of mots) {
    if (/^\d+$/.test(m) || CHIFFRES_ROMAINS.test(m)) break;   // "4", "III" : le numéro de l'épisode
    serie.push(m);
  }
  return serie.length ? serie : mots.slice(0, 1);
}

/* Deux titres sont de la même série dans deux cas :
   - ils commencent par au moins 2 mots utiles identiques ("Gran Turismo", "Final Fantasy") ;
   - OU l'un des deux n'a qu'un seul mot de série et c'est le début de l'autre
     ("Burnout 3 Takedown" -> ["burnout"] et "Burnout Revenge" -> ["burnout", "revenge"]).
   Un seul mot commun ne suffit pas sinon : "Silent Hill" et "Silent Scope" n'ont rien à voir. */
function memeSerie(a, b) {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  if (n === 0) return false;
  const utiles = a.slice(0, n).filter(m => !MOTS_VIDES.has(m));
  if (utiles.length >= 2) return true;
  return utiles.length === 1 && Math.min(a.length, b.length) === 1;
}

const Recommandations = {
  _idf: null,           // mot-clé -> son poids (calculé une fois par catalogue)
  _pourCatalogue: null,

  /* Le poids de chaque mot-clé dans CE catalogue. Un mot présent dans plus de 30 %
     des jeux est trop courant pour dire quelque chose : on l'ignore. */
  idf() {
    if (this._idf && this._pourCatalogue === Catalogue.jeux) return this._idf;
    const compte = new Map();
    for (const jeu of Catalogue.jeux) {
      for (const t of new Set(jeu.tags.split(" ").filter(t => t.length >= 3))) {
        compte.set(t, (compte.get(t) || 0) + 1);
      }
    }
    const total = Catalogue.jeux.length;
    this._idf = new Map();
    for (const [t, n] of compte) if (n / total <= 0.3) this._idf.set(t, Math.log(total / n));
    this._pourCatalogue = Catalogue.jeux;
    return this._idf;
  },

  /* LE CALCUL. Renvoie { base, liste } :
       base  = le nombre de jeux qui servent de "goûts" (collection, + wishlist si demandé)
       liste = les jeux conseillés, du meilleur au moins bon, chacun avec sa raison */
  calculer(avecWishlist = true, nombre = 24) {
    if (!Catalogue.pret) return { base: 0, liste: [] };
    const idf = this.idf();

    // 1) Les goûts : chaque jeu possédé (poids 1) ou voulu (poids 0,5) devient un "profil"
    const profils = [];
    const dejaConnus = new Set();   // les jeux à ne pas proposer (déjà possédés ou voulus)
    const ajouterProfil = (titre, poids) => {
      const cle = normaliser(titre);
      dejaConnus.add(cle);
      if (profils.some(p => p.cle === cle)) return;
      profils.push({
        titre, cle, poids,
        tags: new Set(MotsCles.de(titre).split(" ").filter(t => idf.has(t))),
        serie: tokensSerie(titre)
      });
    };
    for (const j of Collection.jeux) ajouterProfil(j.titre, 1);
    for (const i of Wishlist.items) {
      if (avecWishlist) ajouterProfil(i.titre, 0.5); else dejaConnus.add(normaliser(i.titre));
    }
    const base = profils.length;

    // L'affinité de chaque mot-clé = la part de tes goûts qui l'ont (entre 0 et 1)
    const poidsTotal = profils.reduce((s, p) => s + p.poids, 0) || 1;
    const affinite = new Map();
    for (const p of profils) for (const t of p.tags) affinite.set(t, (affinite.get(t) || 0) + p.poids / poidsTotal);

    // 2) La popularité : le rang de chaque jeu dans le top 100
    const rangs = new Map(Populaires.liste().map((j, i) => [j.cle, i + 1]));

    // 3) Une note pour chaque jeu du catalogue
    const notes = [];
    for (const jeu of Catalogue.jeux) {
      if (dejaConnus.has(jeu.cle)) continue;
      const serie = tokensSerie(jeu.titre);
      const tags = jeu.tags.split(" ").filter(t => idf.has(t));
      const rang = rangs.get(jeu.cle) || null;

      let noteSerie = 0, noteTags = 0, plusProche = null, meilleurLien = 0;
      for (const p of profils) {
        const meme = memeSerie(serie, p.serie);
        let commun = 0;
        for (const t of tags) if (p.tags.has(t)) commun += idf.get(t);
        const lien = (meme ? 6 : 0) + commun;         // "à quel point ce jeu ressemble à CE jeu que tu as"
        if (meme) noteSerie = Math.max(noteSerie, p.poids);
        if (lien * p.poids > meilleurLien) { meilleurLien = lien * p.poids; plusProche = { profil: p, serie: meme }; }
      }
      for (const t of tags) if (affinite.has(t)) noteTags += affinite.get(t) * idf.get(t);
      noteTags = Math.min(noteTags / Math.sqrt(Math.max(1, tags.length)), 3);

      const bonusPopularite = rang ? 1.5 * (1 - (rang - 1) / 100) : 0;
      const note = 4 * noteSerie + noteTags + bonusPopularite;

      // On ne garde que les jeux "défendables" : de la même série, populaires, ou vraiment proches
      if (!noteSerie && !rang && noteTags < 1.2) continue;
      if (note <= 0) continue;
      notes.push({ jeu, note, rang, plusProche, noteSerie });
    }
    notes.sort((a, b) => b.note - a.note);

    // 4) De la variété : pas plus de 3 jeux de la même série, et au plus 60 % de suites
    //    (sinon une collection de Burnout ne recevrait que des Burnout : on veut aussi DÉCOUVRIR)
    const parSerie = new Map();
    const liste = [];
    let suites = 0;
    for (const n of notes) {
      const cleSerie = tokensSerie(n.jeu.titre).slice(0, 2).join(" ");
      if ((parSerie.get(cleSerie) || 0) >= 3) continue;
      if (n.noteSerie && suites >= Math.ceil(nombre * 0.6)) continue;
      parSerie.set(cleSerie, (parSerie.get(cleSerie) || 0) + 1);
      if (n.noteSerie) suites++;
      liste.push(n);
      if (liste.length === nombre) break;
    }
    return { base, liste };
  }
};

/* =========================== AFFICHAGE =========================== */

const reco = {
  nombre: 24,
  avecWishlist: localStorage.getItem("suiviPs2.recoWishlist") !== "non"
};

// Le texte qui explique pourquoi on te propose ce jeu
function raisonReco(n) {
  if (n.plusProche && n.plusProche.serie) return "Même série que " + n.plusProche.profil.titre;
  if (n.plusProche && n.plusProche.profil) return "Dans l'esprit de " + n.plusProche.profil.titre;
  return n.rang ? "Un classique de la " + Machine.cfg.nom : "";
}

function afficherReco() {
  const zone = $("reco-liste");
  if (!Catalogue.pret) {
    $("reco-sous-titre").textContent = "";
    zone.innerHTML = `<p class="aucun">Le catalogue est encore en cours de chargement…</p>`;
    $("reco-plus").hidden = true;
    return;
  }
  document.querySelectorAll("#reco-source [data-source]").forEach(b =>
    b.classList.toggle("actif", (b.dataset.source === "wish") === reco.avecWishlist));

  const { base, liste } = Recommandations.calculer(reco.avecWishlist, reco.nombre);
  $("reco-sous-titre").textContent = base
    ? "D'après tes " + base + " jeu" + (base > 1 ? "x" : "") + (reco.avecWishlist && Wishlist.items.length ? " (wishlist comprise)" : "")
    : "Ta collection est vide : voici les classiques " + Machine.cfg.nom + ", pour commencer.";

  zone.innerHTML = "";
  if (!liste.length) {
    zone.innerHTML = `<p class="aucun">Plus rien à te proposer pour l'instant : tu as presque tout vu !</p>`;
  }
  for (const n of liste) {
    const v = n.jeu.versions[0];
    const carte = document.createElement("article");
    carte.className = "reco-carte";
    carte.innerHTML = `
      <span class="reco-carte__image">
        <img src="${esc(Catalogue.urlJaquette(v.fichier))}" alt="" loading="lazy">
        ${n.rang ? `<span class="reco-carte__rang">Top ${n.rang}</span>` : ""}
      </span>
      <strong class="reco-carte__titre">${esc(n.jeu.titre)}</strong>
      <span class="reco-carte__raison">${esc(raisonReco(n))}</span>
      <span class="reco-carte__actions">
        <button class="btn" data-action="wish" title="L'ajouter à ta wishlist">+ Wishlist</button>
        <button class="btn btn--discret" data-action="possede" title="Je l'ai déjà : l'ajouter à ma collection">Je l'ai</button>
      </span>`;
    carte.addEventListener("click", e => {
      const bouton = e.target.closest("button");
      if (!bouton) return;
      if (bouton.dataset.action === "wish") {
        Wishlist.ajouter({ titre: n.jeu.titre, fichier: v.fichier, region: v.region });
        afficherCompteurWishlist();
        notifier(n.jeu.titre + " ajouté à ta wishlist");
      } else {
        Collection.ajouter({ titre: n.jeu.titre, fichier: v.fichier, region: v.region, etat: "complet",
                             statut: "pas-commence", prix: null, dateAchat: "", notes: "" });
        afficherCollection();
        notifier(n.jeu.titre + " ajouté à ta collection");
      }
      // La carte reste là (pour ne pas faire sauter la liste), mais devient une confirmation
      carte.classList.add("reco-carte--fait");
      carte.querySelector(".reco-carte__actions").innerHTML =
        `<span class="reco-carte__ok">${bouton.dataset.action === "wish" ? "★ Dans ta wishlist" : "✓ Dans ta collection"}</span>`;
    });
    zone.appendChild(carte);
  }
  $("reco-plus").hidden = liste.length < reco.nombre;
}

function ouvrirReco() {
  reco.nombre = 24;
  ouvrirFenetre("fenetre-reco");
  afficherReco();
}

$("btn-reco").addEventListener("click", ouvrirReco);
$("reco-plus").addEventListener("click", () => { reco.nombre += 24; afficherReco(); });
$("reco-source").addEventListener("click", e => {
  const b = e.target.closest("[data-source]");
  if (!b) return;
  reco.avecWishlist = b.dataset.source === "wish";
  try { localStorage.setItem("suiviPs2.recoWishlist", reco.avecWishlist ? "oui" : "non"); } catch (err) { /* tant pis */ }
  reco.nombre = 24;
  afficherReco();
});

// Appelée quand le catalogue vient d'arriver : si la fenêtre est ouverte, elle attendait ça
function rafraichirReco() {
  if (!$("fenetre-reco").hidden) afficherReco();
}

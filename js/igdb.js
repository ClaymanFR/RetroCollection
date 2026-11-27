/* =====================================================================
   igdb.js — les vraies infos des jeux (genre, année, éditeur, note…)
   ---------------------------------------------------------------------
   Les infos viennent d'IGDB (igdb.com, la base de données de jeux de
   Twitch). Le site ne lui parle pas directement : il appelle la fonction
   Supabase "igdb" (supabase/functions/igdb/index.ts), qui garde le secret
   Twitch côté serveur. C'est pour ça qu'il faut être CONNECTÉ.

   LE CACHE. Demander IGDB prend du temps (et il limite à 4 requêtes par
   seconde) : chaque réponse est gardée dans le localStorage, par console
   ("suiviPs2.igdb" pour la PS2, "suiviPs2.wii.igdb" pour la Wii).
     - jeu trouvé    : gardé 90 jours ;
     - jeu introuvable : gardé 7 jours (on réessaiera, IGDB s'enrichit).

   Les conditions d'IGDB demandent de citer la source : "Données : IGDB.com"
   apparaît partout où on affiche leurs infos.
   ===================================================================== */

const JOUR = 24 * 3600 * 1000;

const Igdb = {
  _caches: {},          // console -> { titreNormalisé: { jeu, le } }, lu une fois depuis le localStorage
  _enCours: new Map(),  // les titres déjà demandés et pas encore revenus (pour ne pas les demander deux fois)

  cache(consoleId) {
    if (!this._caches[consoleId]) {
      try { this._caches[consoleId] = JSON.parse(localStorage.getItem(Machine.cle("igdb", consoleId))) || {}; }
      catch (e) { this._caches[consoleId] = {}; }
    }
    return this._caches[consoleId];
  },

  sauverCache(consoleId) {
    // On en profite pour jeter ce qui est périmé : sinon le cache grossirait sans fin
    // et finirait par prendre la place de ta collection dans le localStorage (5 Mo en tout)
    const cache = this.cache(consoleId);
    for (const [cle, e] of Object.entries(cache)) {
      if (!e || !(Date.now() - e.le < (e.jeu ? 90 : 7) * JOUR)) delete cache[cle];
    }
    try { localStorage.setItem(Machine.cle("igdb", consoleId), JSON.stringify(cache)); }
    catch (e) { /* localStorage plein : on garde au moins en mémoire */ }
  },

  /* Ce qu'on sait déjà, sans rien demander :
       undefined = pas encore demandé (ou trop ancien), null = introuvable sur IGDB, objet = les infos */
  connu(titre, consoleId = Machine.id) {
    const e = this.cache(consoleId)[normaliser(titre)];
    if (!e) return undefined;
    const duree = e.jeu ? 90 * JOUR : 7 * JOUR;
    return Date.now() - e.le < duree ? e.jeu : undefined;
  },

  disponible() {
    return Boolean(Compte.client && Compte.utilisateur);
  },

  /* Demande à IGDB les titres qu'on ne connaît pas encore (par paquets de 10, la limite
     de la fonction). Renvoie quand tout est revenu. progression(fait, total) est appelée
     après chaque paquet, pour afficher l'avancement. */
  async charger(titres, consoleId = Machine.id, progression = null) {
    if (!this.disponible()) return;
    const aDemander = [...new Set(titres)].filter(t => this.connu(t, consoleId) === undefined);
    const attendre = [];   // les titres déjà demandés par un autre appel : on attend leur réponse
    const nouveaux = [];
    for (const t of aDemander) {
      const cle = consoleId + "|" + normaliser(t);
      if (this._enCours.has(cle)) attendre.push(this._enCours.get(cle));
      else nouveaux.push(t);
    }

    for (let i = 0; i < nouveaux.length; i += 10) {
      const paquet = nouveaux.slice(i, i + 10);
      const promesse = this._demander(paquet, consoleId);
      for (const t of paquet) this._enCours.set(consoleId + "|" + normaliser(t), promesse);
      try { await promesse; }
      finally { for (const t of paquet) this._enCours.delete(consoleId + "|" + normaliser(t)); }
      if (progression) progression(Math.min(i + 10, nouveaux.length), nouveaux.length);
    }
    await Promise.allSettled(attendre);
  },

  async _demander(titres, consoleId) {
    // "|| t" : un titre qui deviendrait vide (un jeu appelé "Platinum"...) serait ignoré par la
    // fonction, et toutes les réponses suivantes seraient décalées d'un cran (les infos d'un
    // jeu attribuées au suivant). On envoie donc toujours un titre non vide.
    const { data, error } = await Compte.client.functions.invoke("igdb", {
      body: { console: consoleId, titres: titres.map(t => titrePourIgdb(t) || t) }
    });
    if (error || !data?.resultats) throw new Error(data?.erreur || error?.message || "réponse vide");
    if (data.resultats.length !== titres.length) throw new Error("réponse incomplète");
    const trouves = data.resultats.map(r => r.jeu ?? null);

    // Deuxième chance pour les titres traduits : IGDB connaît surtout les noms anglais.
    // Le catalogue sait que "La Revanche des Sith" est la version française de
    // "Revenge of the Sith" : on redemande avec le titre anglais.
    if (consoleId === Machine.id && Catalogue.pret) {
      const essais = titres.map((t, i) => trouves[i] ? null : Catalogue.titreAnglais(t))
        .map((anglais, i) => anglais && { i, anglais }).filter(Boolean);
      if (essais.length) {
        const rep = await Compte.client.functions.invoke("igdb", {
          body: { console: consoleId, titres: essais.map(e => titrePourIgdb(e.anglais) || e.anglais) }
        });
        const res = rep.data?.resultats;
        if (Array.isArray(res) && res.length === essais.length) {
          res.forEach((r, k) => { if (r.jeu) trouves[essais[k].i] = r.jeu; });
        }
      }
    }

    const cache = this.cache(consoleId);
    titres.forEach((t, i) => { cache[normaliser(t)] = { jeu: trouves[i], le: Date.now() }; });
    this.sauverCache(consoleId);
  },

  /* Oublie ce qu'on sait d'un jeu (pour redemander à IGDB) */
  oublier(titre, consoleId = Machine.id) {
    delete this.cache(consoleId)[normaliser(titre)];
    this.sauverCache(consoleId);
  },

  /* Les infos d'UN jeu : depuis le cache, sinon on les demande */
  async infos(titre, consoleId = Machine.id) {
    const deja = this.connu(titre, consoleId);
    if (deja !== undefined) return deja;
    await this.charger([titre], consoleId);
    return this.connu(titre, consoleId) ?? null;
  }
};

/* Les titres du catalogue viennent de noms de fichiers : "Ratchet & Clank - Going Commando".
   IGDB écrit plutôt "Ratchet & Clank: Going Commando". On enlève aussi ce qui ne sert pas
   à la recherche (numéro de disque, "Platinum"...). */
function titrePourIgdb(titre) {
  return titre
    .replace(/\s+-\s+/g, ": ")
    .replace(/\b(Disc|Disk|CD)\s*\d+\b/gi, "")
    .replace(/\b(Platinum|Greatest Hits|Best of|Essentials|Nintendo Selects)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* IGDB est en anglais : on traduit les genres et thèmes les plus courants */
const TRADUCTIONS_IGDB = {
  "Platform": "Plateforme", "Puzzle": "Réflexion", "Adventure": "Aventure", "Role-playing (RPG)": "RPG",
  "Shooter": "Tir", "Racing": "Course", "Sport": "Sport", "Fighting": "Combat", "Strategy": "Stratégie",
  "Simulator": "Simulation", "Hack and slash/Beat 'em up": "Beat'em all", "Music": "Musique", "Arcade": "Arcade",
  "Tactical": "Tactique", "Quiz/Trivia": "Quiz", "Card & Board Game": "Cartes et plateau",
  "Point-and-click": "Point & click", "Real Time Strategy (RTS)": "Stratégie temps réel",
  "Turn-based strategy (TBS)": "Stratégie tour par tour", "Visual Novel": "Visual novel", "Pinball": "Flipper",
  "Indie": "Indépendant",
  "Action": "Action", "Fantasy": "Fantastique", "Science fiction": "Science-fiction", "Horror": "Horreur",
  "Thriller": "Thriller", "Survival": "Survie", "Historical": "Historique", "Stealth": "Infiltration",
  "Comedy": "Comédie", "Drama": "Drame", "Sandbox": "Bac à sable", "Educational": "Éducatif", "Kids": "Enfants",
  "Open world": "Monde ouvert", "Warfare": "Guerre", "Party": "Party game", "Mystery": "Mystère",
  "Business": "Gestion", "Romance": "Romance", "Non-fiction": "Documentaire",
  "Single player": "Solo", "Multiplayer": "Multijoueur", "Co-operative": "Coopération", "Split screen": "Écran partagé"
};
const traduireIgdb = mot => Object.hasOwn(TRADUCTIONS_IGDB, mot) ? TRADUCTIONS_IGDB[mot] : mot;

/* ---------- L'affichage dans la fiche d'un jeu ---------- */

/* zone = l'élément où écrire, jeu = le jeu de la collection.
   estToujoursOuvert() dit si la fiche affiche encore CE jeu quand la réponse arrive
   (sinon, on a ouvert un autre jeu entre-temps : on n'écrit rien). */
async function afficherInfosIgdb(zone, jeu, estToujoursOuvert) {
  if (!Igdb.disponible()) {
    zone.innerHTML = `<p class="igdb__vide">Connecte-toi pour voir le genre, l'éditeur et la note de ce jeu.</p>`;
    return;
  }
  let infos = Igdb.connu(jeu.titre);
  if (infos === undefined) {
    // Pas encore en cache : on demande à IGDB, et on vérifie au retour que la fiche montre
    // toujours ce jeu (si on n'a rien attendu, la question ne se pose pas)
    zone.innerHTML = `<p class="igdb__vide">Recherche sur IGDB…</p>`;
    try {
      infos = await Igdb.infos(jeu.titre);
    } catch (err) {
      if (estToujoursOuvert()) zone.innerHTML = `<p class="igdb__vide">IGDB ne répond pas pour l'instant (${esc(err.message)}).</p>`;
      return;
    }
    if (!estToujoursOuvert()) return;
  }
  if (!infos) {
    zone.innerHTML = `<p class="igdb__vide">Ce jeu n'a pas été trouvé sur IGDB.
      <button type="button" class="lien" data-igdb-reessayer>Réessayer</button></p>`;
    zone.querySelector("[data-igdb-reessayer]").addEventListener("click", () => {
      Igdb.oublier(jeu.titre);
      afficherInfosIgdb(zone, jeu, estToujoursOuvert);
    });
    return;
  }

  // Le cache du localStorage peut être abîmé : on vérifie que les listes sont bien des listes de textes
  const liste = v => Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
  const genres = liste(infos.genres);
  const pastilles = [...genres, ...liste(infos.themes).filter(t => t !== "Action" || !genres.length)]
    .map(traduireIgdb).filter((m, i, l) => l.indexOf(m) === i).slice(0, 6);
  const faits = [
    ["Année", infos.annee],
    ["Éditeur", infos.editeur],
    ["Développeur", infos.developpeur],
    ["Note", infos.note ? infos.note + " / 100" + (infos.nbNotes ? " (" + infos.nbNotes + " avis)" : "") : null],
    ["Mode", liste(infos.modes).map(traduireIgdb).join(", ")]
  ].filter(([, v]) => v);

  // Le lien vers IGDB : seulement une vraie adresse https://www.igdb.com/... esc() empêche le HTML,
  // mais PAS un lien "javascript:..." qui exécuterait du code au clic. Une adresse qui vient de
  // l'extérieur doit toujours être vérifiée avant d'aller dans un href.
  const lienIgdb = typeof infos.url === "string" && /^https:\/\/www\.igdb\.com\//.test(infos.url) ? infos.url : null;
  zone.innerHTML = `
    <div class="igdb">
      ${pastilles.length ? `<div class="igdb__genres">${pastilles.map(p => `<span class="puce-genre">${esc(p)}</span>`).join("")}</div>` : ""}
      <dl class="igdb__faits">${faits.map(([n, v]) => `<div><dt>${n}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${infos.resume ? `<details class="igdb__resume"><summary>Résumé (en anglais)</summary><p>${esc(infos.resume)}</p></details>` : ""}
      <p class="igdb__source">
        ${lienIgdb ? `<a href="${esc(lienIgdb)}" target="_blank" rel="noopener noreferrer">Voir « ${esc(infos.nom)} » sur IGDB</a> · ` : ""}Données : <a href="https://www.igdb.com" target="_blank" rel="noopener">IGDB.com</a>
      </p>
    </div>`;
}

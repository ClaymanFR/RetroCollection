/* =====================================================================
   synchro.js — garder ta collection en ligne (Supabase) sans jamais perdre un jeu
   ---------------------------------------------------------------------
   LE PRINCIPE : "local d'abord".
   Le localStorage reste la copie de travail : la page lit et écrit
   toujours dedans, donc tout reste instantané et marche même sans être
   connecté ou sans internet. En plus, quand tu es connecté, chaque
   changement est envoyé à la base, en arrière-plan.

   COMMENT ON NE PERD RIEN :
   1. La FILE D'ATTENTE. Chaque changement (ajout, modification,
      suppression) est noté dans une liste "à envoyer", elle-même gardée
      dans le localStorage. Un jeu ne quitte cette file que quand la base a
      confirmé l'avoir reçu. Pas de réseau, onglet fermé, pas connecté :
      la file attend, et tout part à la prochaine occasion.
   2. LA DATE DE MODIFICATION. Chaque jeu a un "modifieLe". Si le même jeu
      a été modifié sur deux appareils, c'est la modification la plus
      récente qui gagne (jeu par jeu, pas toute la collection).
   3. LES SUPPRESSIONS SONT MARQUÉES, pas effacées : la ligne garde une
      date "supprime_le". Un autre appareil qui a encore le jeu apprend
      ainsi qu'il a été supprimé, au lieu de le renvoyer dans la base.
   4. À la connexion, on FUSIONNE : les jeux de la base + ceux de cet
      appareil. Un jeu qui n'est que sur cet appareil (ajouté avant d'avoir
      un compte, ou hors connexion) est envoyé, jamais jeté.

   COMMENT ON DÉTECTE LES CHANGEMENTS :
   collection.js et wishlist.js appellent enregistrerListe() au lieu
   d'écrire eux-mêmes dans le localStorage. Cette fonction compare la
   nouvelle liste à l'ancienne (encore dans le localStorage) : jeux
   nouveaux, modifiés ou disparus. Le reste du site n'a rien à savoir de
   la synchronisation : qu'un jeu soit ajouté depuis la fiche, la wishlist,
   les recommandations ou un import, tout passe par là.

   Les clés du localStorage utilisées ici :
     suiviPs2.synchro.attente      la file d'attente
     suiviPs2.synchro.proprietaire l'id du compte à qui appartiennent les
                                   données de cet appareil
     suiviPs2.synchro.sauvegarde   les données d'un AUTRE compte, mises de
                                   côté si quelqu'un d'autre se connecte
                                   sur ce navigateur
   ===================================================================== */

const TABLES = ["collection", "wishlist"];   // même nom en local (Machine.cle) et dans la base
const CLE_ATTENTE = "suiviPs2.synchro.attente";
const CLE_PROPRIO = "suiviPs2.synchro.proprietaire";
const CLE_SAUVEGARDE = "suiviPs2.synchro.sauvegarde";
const PAQUET = 200;   // on envoie par paquets, pour ne pas faire des requêtes énormes

function lireJson(cle, defaut) {
  try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; }
  catch (e) { return defaut; }
}
const lireListe = cle => lireJson(cle, []);

/* Enregistre une liste (collection ou wishlist d'une console) ET note ce qui a changé.
   C'est la seule porte d'entrée pour écrire tes jeux dans le localStorage.
   L'ORDRE compte : on écrit d'abord la liste, et on ne met les changements dans la file
   qu'une fois l'écriture réussie. Si le localStorage est plein, l'écriture échoue : sans cet
   ordre, la file dirait "ce jeu a disparu" alors qu'il est toujours là, et la base en ligne
   le supprimerait. */
function enregistrerListe(table, consoleId, items) {
  const cle = Machine.cle(table, consoleId);
  const changements = Synchro.differences(table, consoleId, lireListe(cle), items);
  ecrireAvecPlace(cle, JSON.stringify(items));
  Synchro.mettreEnAttente(changements);
}

/* Écrit dans le localStorage. S'il est plein (environ 5 Mo par site), on vide d'abord les
   caches IGDB : ils ne servent qu'à aller plus vite et se re-remplissent tout seuls. Si ça ne
   suffit toujours pas, on prévient avec une erreur claire (tes jeux, eux, ne sont jamais effacés). */
function ecrireAvecPlace(cle, texte) {
  try {
    localStorage.setItem(cle, texte);
  } catch (e) {
    for (const id of Object.keys(CONSOLES)) localStorage.removeItem(Machine.cle("igdb", id));
    if (typeof Igdb !== "undefined") Igdb._caches = {};
    try { localStorage.setItem(cle, texte); }
    catch (e2) { throw new Error("plus de place dans le stockage du navigateur"); }
  }
}

/* "L'empreinte" d'un jeu : tous ses champs, dans l'ordre alphabétique (pour que l'ordre
   n'ait pas d'importance), sans modifieLe. Deux empreintes égales = rien n'a changé. */
function empreinte(jeu) {
  const copie = {};
  for (const cle of Object.keys(jeu).sort()) if (cle !== "modifieLe") copie[cle] = jeu[cle];
  return JSON.stringify(copie);
}

/* ---------- La traduction : un jeu JS <-> une ligne de la table SQL ---------- */

const versDate = ms => new Date(msValide(Number(ms))).toISOString();   // millisecondes -> "2026-11-27T14:03:00.000Z"
const versMs = texte => Date.parse(texte) || Date.now();               // et l'inverse

/* La base REFUSE une ligne qui ne respecte pas ses règles (les "check" de schema.sql : état
   connu, prix entre 0 et 999 999,99, date qui existe, textes pas trop longs...). Une ligne
   refusée bloquerait tout l'envoi : on n'envoie donc que des valeurs valides, grâce aux mêmes
   fonctions que l'import (texteValide, prixValide, dateValide dans collection.js). */
function versLigne(table, consoleId, j, userId) {
  const ligne = {
    id: j.id,
    user_id: userId,
    console: consoleId,
    titre: texteValide(j.titre, LIMITES.titre) || "Sans titre",
    fichier: texteValide(j.fichier, LIMITES.fichier) || null,
    region: texteValide(j.region, LIMITES.region) || null,
    ajoute_le: versDate(j.ajouteLe),
    modifie_le: versDate(j.modifieLe || j.ajouteLe),
    supprime_le: null   // un jeu qu'on envoie est vivant (même s'il avait été supprimé puis remis)
  };
  if (table === "collection") {
    ligne.etat = Object.hasOwn(ETATS, j.etat) ? j.etat : null;
    ligne.statut = Object.hasOwn(STATUTS, j.statut) ? j.statut : null;
    ligne.prix = prixValide(j.prix);
    ligne.date_achat = dateValide(j.dateAchat) || null;
    ligne.notes = texteValide(j.notes, LIMITES.notes);
  } else {
    ligne.prix_max = prixValide(j.prixMax);
    ligne.note = texteValide(j.note, LIMITES.notes);
  }
  return ligne;
}

// Une erreur de DONNÉES (code Postgres 22… ou 23… : valeur invalide, règle non respectée),
// et pas une erreur de réseau ou de connexion
const erreurDeDonnees = err => /^2[23]/.test(err?.code || "");

function depuisLigne(table, l) {
  const jeu = {
    id: l.id,
    titre: l.titre,
    fichier: l.fichier,
    region: l.region || ""
  };
  if (table === "collection") {
    jeu.etat = l.etat || "";
    jeu.statut = l.statut || "";
    jeu.prix = l.prix === null ? null : Number(l.prix);
    jeu.dateAchat = l.date_achat || "";
    jeu.notes = l.notes || "";
  } else {
    jeu.prixMax = l.prix_max === null ? null : Number(l.prix_max);
    jeu.note = l.note || "";
  }
  jeu.ajouteLe = versMs(l.ajoute_le);
  jeu.modifieLe = versMs(l.modifie_le);
  return jeu;
}

/* ---------- La synchronisation ---------- */

const Synchro = {
  pret: false,          // vrai quand la base a été lue au moins une fois pour le compte connecté
  enCours: false,       // une lecture ou un envoi est en cours (on n'en fait jamais deux à la fois)
  aRelancer: false,     // un envoi a été demandé pendant qu'un autre tournait
  minuterie: null,
  derniereLecture: 0,
  compteLu: null,       // l'id du compte pour lequel "pret" est vrai

  attente() { return lireJson(CLE_ATTENTE, {}); },
  sauverAttente(a) { ecrireAvecPlace(CLE_ATTENTE, JSON.stringify(a)); },

  /* Compare l'ancienne et la nouvelle liste et renvoie ce qui a changé (sans encore rien
     mettre dans la file : voir enregistrerListe). Les jeux nouveaux ou modifiés reçoivent
     leur date de modification ici, AVANT d'être écrits dans le localStorage. */
  differences(table, consoleId, avant, apres) {
    const avantParId = new Map(avant.map(j => [j.id, empreinte(j)]));
    const presents = new Set();
    const maintenant = Date.now();
    const changements = [];

    for (const j of apres) {
      presents.add(j.id);
      if (avantParId.get(j.id) !== empreinte(j)) {        // nouveau, ou modifié
        j.modifieLe = maintenant;
        changements.push({ table, console: consoleId, id: j.id, supprime: false, le: maintenant });
      }
    }
    for (const id of avantParId.keys()) {
      if (!presents.has(id)) {                              // disparu : supprimé
        changements.push({ table, console: consoleId, id, supprime: true, le: maintenant });
      }
    }
    return changements;
  },

  /* Met les changements dans la file d'attente, et programme leur envoi */
  mettreEnAttente(changements) {
    if (!changements.length) return;
    const attente = this.attente();
    for (const c of changements) attente[c.table + ":" + c.id] = c;
    this.sauverAttente(attente);
    this.programmerEnvoi();
  },

  /* On attend un peu avant d'envoyer : si tu tapes une note, on n'envoie pas une requête par lettre */
  programmerEnvoi(delai = 1500, montrer = true) {
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => this.envoyer(), delai);
    if (montrer && this.pret) this.afficher("envoi");
  },

  /* Envoie la file d'attente à la base */
  async envoyer() {
    const u = Compte.utilisateur;
    if (!u || !this.pret || this.compteLu !== u.id) return;   // pas connecté, ou base pas encore lue : la file attend
    if (this.enCours) { this.aRelancer = true; return; }
    const entrees = Object.entries(this.attente());
    if (!entrees.length) { this.afficher("ok"); return; }

    this.enCours = true;
    this.afficher("envoi");
    try {
      for (const table of TABLES) {
        const listes = {};   // les listes locales, lues une seule fois par console
        const aEnvoyer = [], aSupprimer = [];
        for (const [, e] of entrees) {
          if (e.table !== table) continue;
          listes[e.console] ??= lireListe(Machine.cle(table, e.console));
          const jeu = e.supprime ? null : listes[e.console].find(j => j.id === e.id);
          if (jeu) aEnvoyer.push(versLigne(table, e.console, jeu, u.id));
          else aSupprimer.push(e);
        }
        // upsert = "insert, ou update si la ligne existe déjà" (même user_id + id)
        const upsert = lignes => Compte.client.from(table).upsert(lignes, { onConflict: "user_id,id" });
        for (let i = 0; i < aEnvoyer.length; i += PAQUET) {
          const paquet = aEnvoyer.slice(i, i + PAQUET);
          const { error } = await upsert(paquet);
          if (!error) continue;
          if (!erreurDeDonnees(error)) throw error;   // réseau, connexion... : on réessaiera tout plus tard
          // La base refuse une ligne du paquet : on les envoie une par une, pour que les
          // autres passent quand même. Le jeu refusé reste sur cet appareil (rien n'est effacé).
          for (const ligne of paquet) {
            const { error: e2 } = await upsert([ligne]);
            if (e2 && !erreurDeDonnees(e2)) throw e2;
            if (e2) {
              console.warn("Synchro : la base refuse ce jeu", ligne.titre, e2.message);
              notifier("« " + ligne.titre + " » n'a pas pu être enregistré en ligne (" + e2.message + "). Il reste sur cet appareil.");
            }
          }
        }
        // Les suppressions : on marque la ligne (supprime_le) au lieu de l'effacer
        for (let i = 0; i < aSupprimer.length; i += PAQUET) {
          const paquet = aSupprimer.slice(i, i + PAQUET);
          const quand = versDate(Math.max(...paquet.map(e => e.le)));
          const { error } = await Compte.client.from(table)
            .update({ supprime_le: quand, modifie_le: quand })
            .in("id", paquet.map(e => e.id));
          if (error) throw error;
        }
      }
      // Tout est arrivé : on retire ces jeux de la file… sauf s'ils ont rechangé pendant l'envoi
      const attente = this.attente();
      for (const [cle, e] of entrees) if (attente[cle]?.le === e.le) delete attente[cle];
      this.sauverAttente(attente);
      if (Object.keys(attente).length) this.aRelancer = true;
      else this.afficher("ok");
    } catch (err) {
      console.warn("Synchro : envoi impossible", err);
      this.afficher("erreur", err.message);
      this.programmerEnvoi(30000, false);   // on réessaie dans 30 s (la file, elle, est gardée)
    } finally {
      this.enCours = false;
      if (this.aRelancer) { this.aRelancer = false; this.programmerEnvoi(300); }
    }
  },

  /* Lit toutes les lignes d'une table (la RLS ne renvoie que les tiennes), 1000 par 1000 */
  async toutLire(table) {
    const lignes = [];
    for (let debut = 0; ; debut += 1000) {
      const { data, error } = await Compte.client.from(table).select("*").order("id").range(debut, debut + 999);
      if (error) throw error;
      lignes.push(...data);
      if (data.length < 1000) return lignes;
    }
  },

  /* Lit la base, la fusionne avec cet appareil, puis envoie ce qui manque à la base */
  async synchroniser() {
    const u = Compte.utilisateur;
    if (!u || !Compte.client) return;
    if (this.enCours) { setTimeout(() => this.synchroniser(), 1000); return; }
    this.enCours = true;
    this.afficher("envoi");

    let changePage = false, message = "";
    try {
      const lues = await Promise.all(TABLES.map(t => this.toutLire(t)));
      const lignes = { collection: lues[0], wishlist: lues[1] };
      // Déconnecté (ou changé de compte) pendant qu'on attendait la base : ces lignes ne sont
      // plus celles du compte connecté, on ne les mélange surtout pas avec cet appareil
      if (Compte.utilisateur?.id !== u.id) {
        this.enCours = false;
        if (Compte.utilisateur) this.synchroniser();
        return;
      }

      // À qui sont les données de cet appareil ? (lu APRÈS la requête : si tu as modifié
      // un jeu pendant qu'on attendait la base, la modification est bien prise en compte)
      const proprio = localStorage.getItem(CLE_PROPRIO);
      let source;   // les données "de cet appareil" à fusionner avec la base
      if (!proprio || proprio === u.id) {
        source = { listes: null, attente: this.attente() };           // les tiennes (ou celles d'avant le compte)
      } else {
        // Les données de cet appareil sont à un AUTRE compte : on les met de côté (sans rien perdre),
        // et si TES données avaient été mises de côté avant, on les reprend.
        const sauvegardes = lireJson(CLE_SAUVEGARDE, {});   // { idDuCompte: ses données }
        sauvegardes[proprio] = this.photo();
        const miennes = sauvegardes[u.id];
        delete sauvegardes[u.id];
        localStorage.setItem(CLE_SAUVEGARDE, JSON.stringify(sauvegardes));
        message = "Les jeux de l'autre compte de ce navigateur sont mis de côté : ils reviendront à sa prochaine connexion.";
        source = miennes ? { listes: miennes.listes, attente: miennes.attente || {} } : { listes: {}, attente: {} };
      }

      const attente = source.attente;
      for (const table of TABLES) {
        for (const consoleId of Object.keys(CONSOLES)) {
          const cle = Machine.cle(table, consoleId);
          const local = source.listes ? (source.listes[cle] || []) : lireListe(cle);
          const enLigne = lignes[table].filter(l => l.console === consoleId);
          const texte = JSON.stringify(this.fusionner(table, consoleId, local, enLigne, attente));
          if (texte !== localStorage.getItem(cle)) {
            ecrireAvecPlace(cle, texte);   // écrit directement : ce n'est pas un changement à renvoyer
            changePage = true;
          }
        }
      }
      this.sauverAttente(attente);
      localStorage.setItem(CLE_PROPRIO, u.id);
      this.pret = true;
      this.compteLu = u.id;
      this.derniereLecture = Date.now();
    } catch (err) {
      console.warn("Synchro : lecture impossible", err);
      this.afficher("erreur", err.message);
      this.enCours = false;
      return;
    }
    this.enCours = false;
    if (changePage) this.rafraichirPage();
    if (message) notifier(message);
    await this.envoyer();
  },

  /* Fusionne, jeu par jeu, les jeux de cet appareil et ceux de la base */
  fusionner(table, consoleId, local, enLigne, attente) {
    const resultat = [];
    const localParId = new Map(local.map(j => [j.id, j]));
    const dejaVus = new Set();

    for (const l of enLigne) {
      dejaVus.add(l.id);
      const cle = table + ":" + l.id;
      const changementLocal = attente[cle];
      if (changementLocal && changementLocal.le >= versMs(l.modifie_le)) {
        // Cet appareil a une modification PLUS RÉCENTE que la base : on la garde (elle sera envoyée)
        const jeu = localParId.get(l.id);
        if (!changementLocal.supprime && jeu) resultat.push(jeu);
        continue;
      }
      if (changementLocal) delete attente[cle];          // la base est plus récente : elle gagne
      if (!l.supprime_le) resultat.push(depuisLigne(table, l));
    }

    // Les jeux qui ne sont QUE sur cet appareil : on les garde et on les enverra
    for (const jeu of local) {
      if (dejaVus.has(jeu.id)) continue;
      const cle = table + ":" + jeu.id;
      attente[cle] ??= { table, console: consoleId, id: jeu.id, supprime: false, le: jeu.modifieLe || jeu.ajouteLe || Date.now() };
      if (!attente[cle].supprime) resultat.push(jeu);
    }
    return resultat;
  },

  /* Toutes les données de cet appareil, pour les mettre de côté */
  photo() {
    const listes = {};
    for (const table of TABLES) for (const id of Object.keys(CONSOLES)) {
      const cle = Machine.cle(table, id);
      listes[cle] = lireListe(cle);
    }
    return { date: Date.now(), listes, attente: this.attente() };
  },

  /* Redessine la page avec les données fusionnées */
  rafraichirPage() {
    Collection.charger();
    Wishlist.charger();
    afficherCollection();
    afficherCompteurWishlist();
    if (!$("fenetre-wishlist").hidden) rafraichirWishlist();
  },

  /* Appelée par compte.js : connexion, déconnexion, ou page rechargée */
  changementDeCompte() {
    const u = Compte.utilisateur;
    if (!u) {
      this.pret = false;
      this.compteLu = null;
      return;
    }
    if (this.compteLu !== u.id || Date.now() - this.derniereLecture > 30000) this.synchroniser();
  },

  /* Avant de se déconnecter : on essaie d'envoyer ce qui attend encore */
  async avantDeconnexion() {
    // Un envoi est peut-être déjà en route : on le laisse finir (10 secondes au plus)
    for (let i = 0; this.enCours && i < 100; i++) await new Promise(r => setTimeout(r, 100));
    clearTimeout(this.minuterie);
    await this.envoyer();
    return Object.keys(this.attente()).length === 0;
  },

  /* Le petit indicateur à côté de ton nom */
  afficher(etatSynchro, detail = "") {
    const el = document.getElementById("compte-synchro");
    if (!el) return;
    const textes = {
      ok:     ["☁ À jour", "Ta collection est enregistrée en ligne."],
      envoi:  ["⟳ Envoi…", "Envoi de tes changements en cours."],
      erreur: ["⚠ En attente", "Pas pu joindre la base (" + detail + "). Tes changements sont gardés sur cet appareil et seront envoyés dès que possible."]
    };
    const [texte, titre] = textes[etatSynchro] || textes.ok;
    el.textContent = texte;
    el.title = titre;
    el.dataset.etat = etatSynchro;
  }
};

// Quand tu reviens sur l'onglet (après avoir utilisé ton téléphone, par exemple) : on relit la base
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Compte.utilisateur) Synchro.changementDeCompte();
});
// Quand internet revient : on envoie ce qui attendait
window.addEventListener("online", () => Synchro.programmerEnvoi(500));

/* =====================================================================
   collection.js — TES jeux, enregistrés dans le navigateur
   ---------------------------------------------------------------------
   On utilise le localStorage : un petit espace de stockage que chaque
   navigateur offre aux pages web. Il ne garde que du TEXTE, donc on
   transforme notre tableau de jeux en texte avec JSON.stringify(),
   et on le relit avec JSON.parse().

   Si tu es connecté avec Google, chaque changement est AUSSI envoyé à la
   base en ligne (voir synchro.js) : le localStorage sert alors de copie
   locale, rapide et utilisable sans internet. Sans être connecté, les
   données restent dans CE navigateur : pense à faire "Exporter" de temps
   en temps pour avoir une sauvegarde (voir echange.js).

   Il y a une collection par console (PS2, Wii) : voir consoles.js.

   Un jeu de la collection ressemble à ça :
   {
     id: "lq3k9x2ab",               identifiant unique
     titre: "Shadow of the Colossus",
     fichier: "Shadow of the Colossus (Europe) (En,Fr,De,Es,It).png",  ou null
     region: "Europe",
     etat: "complet",               complet | sans-notice | loose
     statut: "termine",             pas-commence | en-cours | termine | cent
     prix: 15,                      prix payé en €, ou null
     dateAchat: "2025-08-14",       ou ""
     notes: "Trouvé en brocante",
     ajouteLe: 1732567890123        date d'ajout (en millisecondes)
   }
   ===================================================================== */

// La clé du localStorage dépend de la console active (voir consoles.js) :
// "suiviPs2.collection" pour la PS2, "suiviPs2.wii.collection" pour la Wii.
const cleCollection = () => Machine.cle("collection");

// Les libellés affichés pour chaque valeur possible
const ETATS = {
  "complet": "Complet (boîte + notice)",
  "sans-notice": "Sans notice",
  "loose": "Disque seul"
};
const STATUTS = {
  "pas-commence": "Pas commencé",
  "en-cours": "En cours",
  "termine": "Terminé",
  "cent": "100 %"
};

const Collection = {
  jeux: [],

  charger() {
    try {
      const texte = localStorage.getItem(cleCollection());
      const lus = texte ? JSON.parse(texte) : [];
      // (on écarte ce qui n'est pas un jeu : le localStorage a pu être modifié à la main)
      this.jeux = Array.isArray(lus) ? lus.filter(j => j && typeof j.titre === "string" && typeof j.id === "string") : [];
    } catch (e) {
      this.jeux = [];
    }
  },

  sauver() {
    // enregistrerListe (synchro.js) écrit dans le localStorage ET note ce qui a changé,
    // pour l'envoyer à la base en ligne si tu es connecté
    try {
      enregistrerListe("collection", Machine.id, this.jeux);
    } catch (e) {
      // Pas pu enregistrer (stockage plein) : on revient à ce qui est vraiment enregistré,
      // pour que la page ne montre pas un jeu qui disparaîtrait au prochain rechargement
      this.charger();
      notifier("Pas pu enregistrer : " + e.message + ". Exporte ta collection pour la mettre à l'abri.");
      throw e;
    }
  },

  ajouter(jeu) {
    const nouveau = { ...jeu, id: nouvelId(), ajouteLe: Date.now() };
    this.jeux.push(nouveau);
    this.sauver();
    return nouveau;
  },

  modifier(id, changements) {
    const jeu = this.trouver(id);
    if (!jeu) return;
    Object.assign(jeu, changements); // copie les champs de "changements" dans "jeu"
    this.sauver();
  },

  supprimer(id) {
    this.jeux = this.jeux.filter(j => j.id !== id);
    this.sauver();
  },

  trouver(id) {
    return this.jeux.find(j => j.id === id);
  },

  combienDe(titre) {
    return this.jeux.filter(j => j.titre === titre).length;
  }
};

// Un identifiant "assez unique" : la date en base 36 + un peu de hasard
function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ===================== NETTOYER UN JEU =====================
   Un jeu peut venir d'un fichier importé (.json, .csv, .txt) : on ne sait
   pas ce qu'il contient. Un prix "beaucoup", une date "2025-13-45", un titre
   de 5 000 lettres ou un objet à la place d'un texte feraient planter
   l'affichage, ou seraient REFUSÉS par la base en ligne (ce qui bloquerait
   la synchronisation). On ne garde donc que des valeurs du bon type, dans
   les bonnes limites. Ces limites sont les mêmes que celles de la base
   (voir supabase/schema.sql). On ne fait jamais confiance à ce qui vient
   de l'extérieur. */
const LIMITES = { id: 40, titre: 300, fichier: 300, region: 100, notes: 2000 };

// Un texte (coupé à la longueur max), ou "" si ce n'est pas un texte
const texteValide = (v, max) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").trim().slice(0, max);

// Un prix : un nombre entre 0 et 999 999,99 (la limite de la base), sinon null
function prixValide(v) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= 0 && n < 1e6 ? Math.round(n * 100) / 100 : null;
}

// Une date "AAAA-MM-JJ" qui existe vraiment ("2025-02-30" n'existe pas), sinon ""
function dateValide(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
  const d = new Date(v + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().startsWith(v) ? v : "";
}

// Une date en millisecondes (ajouteLe, modifieLe), sinon maintenant
const msValide = v => (Number.isFinite(v) && v > 0 && v < 4102444800000 ? v : Date.now());   // avant l'an 2100

/* Renvoie une COPIE propre du jeu, ou null s'il n'a pas de titre.
   souhait = true pour un jeu de la wishlist (prixMax et note au lieu de prix, état...) */
function nettoyerJeu(j, souhait = false) {
  if (!j || typeof j !== "object") return null;
  const titre = texteValide(j.titre, LIMITES.titre);
  if (!titre) return null;
  const propre = {
    id: typeof j.id === "string" && j.id && j.id.length <= LIMITES.id ? j.id : nouvelId(),
    titre,
    fichier: texteValide(j.fichier, LIMITES.fichier) || null,
    region: texteValide(j.region, LIMITES.region),
    ajouteLe: msValide(j.ajouteLe)
  };
  if (Number.isFinite(j.modifieLe)) propre.modifieLe = msValide(j.modifieLe);
  if (souhait) {
    propre.prixMax = prixValide(j.prixMax);
    propre.note = texteValide(j.note, LIMITES.notes);
  } else {
    // Object.hasOwn et pas ETATS[j.etat] : ETATS["__proto__"] existe (c'est un piège classique en JS)
    propre.etat = Object.hasOwn(ETATS, j.etat) ? j.etat : "complet";
    propre.statut = Object.hasOwn(STATUTS, j.statut) ? j.statut : "pas-commence";
    propre.prix = prixValide(j.prix);
    propre.dateAchat = dateValide(j.dateAchat);
    propre.notes = texteValide(j.notes, LIMITES.notes);
  }
  return propre;
}

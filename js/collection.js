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
      this.jeux = texte ? JSON.parse(texte) : [];
    } catch (e) {
      this.jeux = [];
    }
  },

  sauver() {
    // enregistrerListe (synchro.js) écrit dans le localStorage ET note ce qui a changé,
    // pour l'envoyer à la base en ligne si tu es connecté
    enregistrerListe("collection", Machine.id, this.jeux);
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

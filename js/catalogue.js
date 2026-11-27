/* =====================================================================
   catalogue.js — la liste de TOUS les jeux de la console active, avec leurs jaquettes
   ---------------------------------------------------------------------
   D'où viennent les données ?
   Le projet "libretro-thumbnails" (utilisé par RetroArch) range sur GitHub
   une image de jaquette pour chaque jeu, un dépôt par console, par exemple :
     github.com/libretro-thumbnails/Sony_-_PlayStation_2
     github.com/libretro-thumbnails/Nintendo_-_Wii
   (le dépôt de la console active est donné par consoles.js : Machine.cfg.depot)
   Le dossier "Named_Boxarts" contient un fichier par jeu et par région,
   par exemple : "Ico (Europe) (En,Fr,De,Es,It).png"

   Plutôt que de recopier des milliers de noms à la main, on demande à l'API de
   GitHub la liste des fichiers de ce dossier. Le nom du fichier nous
   donne le titre et la région, et l'image sert de jaquette.

   Pour ne pas redemander la liste à chaque visite (GitHub limite à
   60 requêtes par heure sans compte), on la garde dans le localStorage
   du navigateur pendant 30 jours (un cache par console).
   ===================================================================== */

const DUREE_CACHE = 30 * 24 * 60 * 60 * 1000; // 30 jours en millisecondes

const Catalogue = {
  jeux: [],          // [{ titre, cle, versions: [{ fichier, tags, region }] }]
  branche: "master", // la branche Git où sont les images
  pret: false,

  /* Charge le catalogue : depuis le cache si possible, sinon depuis GitHub.
     "async" veut dire que la fonction attend des réponses réseau (await). */
  async charger(forcer = false) {
    // On note pour QUELLE console on charge : si on change de console pendant que
    // les réponses arrivent, on jette le résultat (ce n'est plus la bonne console).
    const id = Machine.id;
    const cfg = Machine.cfg;
    const api = "https://api.github.com/repos/" + cfg.depot;
    this.pret = false;
    this.jeux = [];

    if (!forcer) {
      const enCache = lireCache(id);
      if (enCache) {
        this.installer(enCache);
        return;
      }
    }

    // 1) Infos du dépôt -> nom de la branche principale
    const depot = await lireJSON(api);
    const branche = depot.default_branch;

    // 2) Contenu de la racine -> on cherche le dossier Named_Boxarts
    const racine = await lireJSON(api + "/git/trees/" + branche);
    const dossier = racine.tree.find(e => e.path === "Named_Boxarts");
    if (!dossier) throw new Error("Dossier Named_Boxarts introuvable");

    // 3) Contenu du dossier -> tous les noms de fichiers .png
    //    (mode 120000 = lien symbolique : on les ignore, l'image ne s'afficherait pas)
    //    On écarte aussi les fichiers marqués avec un tag à exclure (Machine.cfg.exclure) :
    //    par exemple les jeux Wii à télécharger, "(WiiWare)" ou "(Virtual Console)".
    const arbre = await lireJSON(api + "/git/trees/" + dossier.sha);
    const exclus = cfg.exclure.map(t => "(" + t + ")");
    const fichiers = arbre.tree
      .filter(e => e.type === "blob" && e.mode !== "120000" && e.path.endsWith(".png"))
      .map(e => e.path)
      .filter(nom => !exclus.some(t => nom.includes(t)));

    const donnees = { branche, fichiers, date: Date.now() };
    try {
      localStorage.setItem(Machine.cle("catalogue", id), JSON.stringify(donnees));
    } catch (e) {
      // localStorage plein ou désactivé : pas grave, ça marchera quand même
    }
    if (id !== Machine.id) return;   // on a changé de console entre-temps : ce catalogue n'est plus demandé
    this.installer(donnees);
  },

  /* Transforme la liste de fichiers en liste de jeux.
     Un même jeu a souvent plusieurs fichiers (Europe, USA, France…) :
     on les regroupe sous un seul titre. */
  installer({ branche, fichiers }) {
    this.branche = branche;
    const parTitre = new Map(); // Map = un dictionnaire clé -> valeur

    for (const fichier of fichiers) {
      const infos = analyserNom(fichier);
      const cle = normaliser(infos.titre);
      if (!parTitre.has(cle)) {
        parTitre.set(cle, { titre: infos.titre, cle, versions: [] });
      }
      parTitre.get(cle).versions.push({ fichier, tags: infos.tags, region: infos.region });
    }

    // Pour chaque jeu, on met en premier la version la plus "française"
    // et on calcule ses mots-clés de recherche (voir mots-cles.js)
    for (const jeu of parTitre.values()) {
      jeu.versions.sort((a, b) => scoreRegion(a.region) - scoreRegion(b.region));
      jeu.tags = MotsCles.de(jeu.titre);
    }

    this.jeux = [...parTitre.values()].sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
    this.pret = true;
  },

  /* L'adresse de l'image d'une jaquette. Le dépôt est celui de la console ACTIVE
     (Machine.cfg.depot) et pas celui du catalogue chargé : au moment où l'on change de
     console, la page est redessinée avant que le nouveau catalogue soit arrivé, et les
     jaquettes doivent déjà pointer vers le bon dépôt. */
  urlJaquette(fichier) {
    return "https://raw.githubusercontent.com/" + Machine.cfg.depot + "/" + this.branche +
           "/Named_Boxarts/" + encodeURIComponent(fichier);
  },

  /* L'adresse d'une capture d'écran du jeu (dossier Named_Snaps du même dépôt,
     même nom de fichier que la jaquette). Elle existe pour ~92 % des jeux. */
  urlCapture(fichier) {
    return "https://raw.githubusercontent.com/" + Machine.cfg.depot + "/" + this.branche +
           "/Named_Snaps/" + encodeURIComponent(fichier);
  },

  /* Recherche : chaque mot tapé doit être le DÉBUT d'un mot du titre
     ("jak" trouve "Jak and Daxter", "ico" ne trouve pas "Unicorn"),
     OU le début d'un mot-clé du jeu ("catch" trouve "WWE SmackDown", voir
     mots-cles.js). Les jeux dont le titre contient déjà tous les mots passent
     devant ceux trouvés seulement grâce aux mots-clés ; ensuite, ceux dont le
     titre COMMENCE par la recherche, puis les titres les plus courts. */
  chercher(texte, max = 60) {
    const q = normaliser(texte);
    if (!q) return [];
    const mots = q.split(" ");
    const dansTitre = j => mots.every(m => (" " + j.cle).includes(" " + m));
    const trouves = this.jeux.filter(j =>
      mots.every(m => (" " + j.cle).includes(" " + m) || MotsCles.contient(j.tags, m)));
    trouves.sort((a, b) => {
      const titreA = dansTitre(a) ? 0 : 1;
      const titreB = dansTitre(b) ? 0 : 1;
      const debutA = a.cle.startsWith(q) ? 0 : 1;
      const debutB = b.cle.startsWith(q) ? 0 : 1;
      return titreA - titreB || debutA - debutB || a.titre.length - b.titre.length;
    });
    return trouves.slice(0, max);
  },

  /* Les "traductions" d'un jeu dans le catalogue. Dans le dépôt, chaque langue est un jeu à part :
       "Star Wars - Episode III - La Revanche des Sith" (France)
       "Star Wars - Episode III - Revenge of the Sith"  (Europe, USA)
       "Star Wars - Episode III - Die Rache der Sith"   (Germany)
     On les reconnaît à leur début identique : tout sauf le dernier morceau après " - ".
     Renvoie les AUTRES jeux du catalogue (pas celui-ci). Les jeux sans " - " n'en ont pas. */
  traductions(titre) {
    const morceaux = titre.split(/\s+-\s+/);
    if (morceaux.length < 2) return [];
    const debut = j => normaliser(j.titre.split(/\s+-\s+/).slice(0, -1).join(" "));
    const cible = normaliser(morceaux.slice(0, -1).join(" "));
    return this.jeux.filter(j =>
      j.titre !== titre && j.titre.split(/\s+-\s+/).length === morceaux.length && debut(j) === cible);
  },

  /* Le titre anglais d'un jeu européen traduit (pour IGDB, qui connaît surtout les noms
     anglais). On est PRUDENT, car deux jeux qui commencent pareil peuvent être deux jeux
     différents ("Thrillville - Le Parc en Folie" n'est pas "Thrillville - Off the Rails") :
       - le jeu n'existe que dans UN pays non anglophone (France, Allemagne...) ;
       - la traduction anglaise n'existe PAS dans cette langue (sinon un joueur français
         aurait eu celle-là : la version française est donc un autre jeu) ;
       - et il n'y a qu'UNE seule traduction anglaise possible. Sinon : null, on ne devine pas. */
  titreAnglais(titre) {
    const lui = this.jeux.find(j => j.titre === titre);
    if (!lui) return null;
    const pays = [...new Set(lui.versions.map(v => v.region))];
    const langue = LANGUE_DU_PAYS[pays[0]];
    if (pays.length !== 1 || !langue) return null;
    const anglais = this.traductions(titre).filter(j =>
      j.versions.some(v => /USA|Europe|UK|Australia/.test(v.region)) &&
      !j.versions.some(v => v.region === pays[0] || v.tags.some(t => t.split(",").includes(langue))));
    return anglais.length === 1 ? anglais[0].titre : null;
  }
};

/* ---------- Petites fonctions utilitaires ---------- */

// Le code de langue écrit dans les noms de fichiers ("(En,Fr,De)") pour chaque pays
const LANGUE_DU_PAYS = { France: "Fr", Germany: "De", Spain: "Es", Italy: "It", Netherlands: "Nl", Sweden: "Sv", Portugal: "Pt" };

// fetch + vérification + conversion en objet JS
async function lireJSON(url) {
  const reponse = await fetch(url);
  if (reponse.status === 403) {
    throw new Error("GitHub limite le nombre de requêtes : réessaie dans une heure.");
  }
  if (!reponse.ok) throw new Error("Erreur " + reponse.status + " en contactant GitHub");
  return reponse.json();
}

function lireCache(id) {
  try {
    const donnees = JSON.parse(localStorage.getItem(Machine.cle("catalogue", id)));
    // Un cache abîmé ferait échouer le chargement à CHAQUE visite (même "Réessayer" relirait
    // le même cache) : on vérifie qu'il a la bonne forme, sinon on redemande à GitHub
    const valide = donnees && typeof donnees.branche === "string" && Array.isArray(donnees.fichiers) &&
                   donnees.fichiers.every(f => typeof f === "string");
    if (valide && Date.now() - donnees.date < DUREE_CACHE) return donnees;
  } catch (e) { /* cache absent ou abîmé */ }
  return null;
}

/* "Getaway, The (Europe) (En,Fr).png"
   -> { titre: "The Getaway", tags: ["Europe", "En,Fr"], region: "Europe" } */
function analyserNom(fichier) {
  const nom = fichier.replace(/\.png$/i, "");
  const coupure = nom.indexOf(" (");
  let titre = (coupure === -1 ? nom : nom.slice(0, coupure)).trim();
  // Un nom de fichier ne peut pas contenir "&" : le dépôt l'a remplacé par "_"
  // ("Ratchet _ Clank"). On remet le "&" pour l'affichage.
  titre = titre.replace(/ _ /g, " & ");
  // Les noms d'archives mettent l'article à la fin : "Getaway, The" -> "The Getaway"
  titre = titre.replace(/^(.*), (The|A|An|Le|La|Les|Der|Die|Das)( - .*)?$/,
                        (_, debut, article, suite) => article + " " + debut + (suite || ""));
  // Le contenu de chaque paire de parenthèses
  const tags = [...nom.matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
  return { titre, tags, region: tags[0] || "?" };
}

// "Ōkami : L'épopée!" -> "okami l epopee"  (pour comparer sans accents ni majuscules)
function normaliser(texte) {
  return texte
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "") // enlève les accents
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Plus le score est petit, plus la version est proche d'une version française
function scoreRegion(region) {
  if (/France/.test(region)) return 0;
  if (/Europe|UK|Australia/.test(region)) return 1;
  if (/USA/.test(region)) return 2;
  if (/Japan/.test(region)) return 3;
  return 4;
}

// "Europe" -> "PAL", "USA" -> "NTSC-U", "Japan" -> "NTSC-J"
function standardVideo(region) {
  if (/USA|Canada|Brazil|Latin America/.test(region)) return "NTSC-U";
  if (/Japan|Korea|Asia|Taiwan|China/.test(region)) return "NTSC-J";
  if (region === "?" || !region) return "";
  return "PAL";
}

// Ce que veut dire PAL / NTSC-U / NTSC-J (affiché en infobulle quand on survole le standard d'un jeu)
function explicationStandard(region) {
  switch (standardVideo(region)) {
    case "PAL": return "PAL : version européenne (Europe, Australie…). La région des jeux PAL est verrouillée sur les consoles européennes.";
    case "NTSC-U": return "NTSC-U : version américaine (USA, Canada…).";
    case "NTSC-J": return "NTSC-J : version japonaise (et Asie).";
    default: return "";
  }
}

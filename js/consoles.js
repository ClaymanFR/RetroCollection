/* =====================================================================
   consoles.js — les consoles gérées par le site (PS2 et Wii)
   ---------------------------------------------------------------------
   Le site fait EXACTEMENT la même chose pour chaque console : un catalogue,
   une collection, une wishlist, des jaquettes en 3D. Ce qui change d'une
   console à l'autre est rangé ici, dans une "fiche" par console :
   le dépôt GitHub des jaquettes, le nom affiché, les textes d'exemple...

   "Machine" est la console ACTIVE (celle qu'on regarde en ce moment).
   Elle est enregistrée dans le localStorage pour qu'on retrouve la même
   console à la prochaine visite. Les autres fichiers demandent à Machine :
     Machine.id   -> "ps2" ou "wii"
     Machine.cfg  -> la fiche de la console active
     Machine.cle("collection") -> la clé du localStorage pour CETTE console

   Chaque console a ses propres données : ta collection PS2 et ta collection
   Wii ne se mélangent jamais. Pour la PS2 on garde les anciennes clés
   (suiviPs2.collection...) pour ne rien perdre de ce qui est déjà enregistré ;
   pour la Wii elles portent un petit "wii." en plus (suiviPs2.wii.collection).

   Pour ajouter une troisième console un jour : ajoute une fiche ici, une liste
   de jeux populaires dans populaires.js et un thème dans style.css
   (:root[data-console="..."]).
   ===================================================================== */

const CONSOLES = {
  ps2: {
    id: "ps2",
    nom: "PS2",                       // dans les phrases : "les jeux PS2"
    sigle: "PS2",                     // écrit sur le bandeau et la tranche des boîtiers
    titre: "Ma collection PS2",
    depot: "libretro-thumbnails/Sony_-_PlayStation_2",
    prefixeCle: "suiviPs2.",          // anciennes clés conservées
    logo: "img/ps2-logo.png",         // le logo de la PS2 (le carré qui tourne s'affiche s'il manque)
    avecDates: true,                  // on a les dates de sortie (dates-sortie.js)
    exclure: [],                      // tags de fichiers à ignorer dans le catalogue
    exemples: "Kingdom Hearts, Jak, Ratchet",
    exemplesWish: "Ico, Okami, Jak"
  },
  wii: {
    id: "wii",
    nom: "Wii",
    sigle: "Wii",
    titre: "Ma collection Wii",
    depot: "libretro-thumbnails/Nintendo_-_Wii",
    prefixeCle: "suiviPs2.wii.",
    logo: "img/wii-logo.svg",         // le logo de la Wii (une image SVG marche comme un PNG ; sinon une pastille "Wii" est dessinée en CSS)
    avecDates: false,                 // pas de source de dates de sortie pour la Wii (pour l'instant)
    // Le dépôt contient aussi les jeux à TÉLÉCHARGER (Virtual Console, WiiWare), des démos,
    // des mises à jour... Ce ne sont pas des disques qu'on peut posséder : on les ignore.
    exclure: ["Virtual Console", "WiiWare", "Demo", "DLC", "Update", "Beta"],
    exemples: "Mario Kart, Zelda, Wii Sports",
    exemplesWish: "Xenoblade, Okami, Mario Galaxy"
  }
};

const Machine = {
  id: "ps2",

  get cfg() { return CONSOLES[this.id]; },

  /* La clé du localStorage pour une donnée de cette console.
     (id = une autre console que l'active, si on en a besoin) */
  cle(nom, id = this.id) { return CONSOLES[id].prefixeCle + nom; },

  /* Change de console et s'en souvient pour la prochaine visite */
  definir(id) {
    if (!estUneConsole(id)) return;
    this.id = id;
    try { localStorage.setItem("suiviPs2.console", id); } catch (e) { /* tant pis */ }
  }
};

// Est-ce bien une de NOS consoles ? (Object.hasOwn et pas CONSOLES[id] : CONSOLES["constructor"]
// existe aussi, comme sur tout objet JavaScript, et ferait planter la page)
const estUneConsole = id => typeof id === "string" && Object.hasOwn(CONSOLES, id);

// Au chargement de la page : on reprend la console de la dernière visite
try {
  const derniere = localStorage.getItem("suiviPs2.console");
  if (estUneConsole(derniere)) Machine.id = derniere;
} catch (e) { /* localStorage inaccessible : on reste sur la PS2 */ }

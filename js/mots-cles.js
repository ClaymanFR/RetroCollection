/* =====================================================================
   mots-cles.js — des "tags" pour la recherche (catch → WWE, anakin → Star Wars…)
   ---------------------------------------------------------------------
   Le catalogue ne connaît que les TITRES des jeux. Donc taper "catch" ne
   trouve pas "WWE SmackDown vs. Raw 2009" : le mot n'est pas dans le titre.

   Ici, on écrit des RÈGLES à la main. Chaque règle dit :
     "si le titre contient l'un de ces mots (si),
      alors le jeu répond aussi à ces mots-clés (mots)".

   Exemple : { si: ["wwe", "smackdown"], mots: ["catch", "lutte"] }
   -> "WWE SmackDown vs. Raw 2009" est trouvé en tapant "catch" ou "lutte".

   Pour ajouter un mot-clé, ajoute-le dans "mots" d'une règle. Pour une
   nouvelle série de jeux, ajoute une règle. Pas besoin de mettre les accents
   ni les majuscules : tout est normalisé (voir normaliser() dans catalogue.js).

   Comment "si" est comparé au titre :
   - un mot de 4 lettres ou plus doit être le DÉBUT d'un mot du titre
     ("wrestl" trouve Wrestling, Wrestle, WrestleMania) ;
   - un mot de 3 lettres ou moins doit être un mot ENTIER ("gt" ne doit pas
     trouver "GTA").
   ===================================================================== */

const REGLES_MOTS_CLES = [

  /* ----- Sports ----- */
  { si: ["wwe", "wwf", "smackdown", "wrestl", "royal rumble", "def jam", "tna", "rumble roses", "ecw"],
    mots: ["catch", "lutte", "lutteur", "wrestling", "combat", "sport"] },
  { si: ["fifa", "pro evolution", "winning eleven", "pes", "uefa", "world cup", "football", "soccer", "this is football", "fifa street"],
    mots: ["foot", "football", "soccer", "ballon", "match", "sport"] },
  { si: ["nba", "ncaa basketball", "basketball"],
    mots: ["basket", "basketball", "nba", "sport"] },
  { si: ["nfl", "madden", "ncaa football"],
    mots: ["football americain", "nfl", "madden", "sport"] },
  { si: ["nhl", "hockey"],
    mots: ["hockey", "glace", "sport"] },
  { si: ["mlb", "baseball"],
    mots: ["baseball", "sport"] },
  { si: ["tennis", "virtua tennis", "top spin", "smash court"],
    mots: ["tennis", "raquette", "sport"] },
  { si: ["golf", "tiger woods", "everybody's golf", "hot shots golf"],
    mots: ["golf", "sport"] },
  { si: ["rugby"],
    mots: ["rugby", "sport"] },
  { si: ["fight night", "knockout kings", "boxing", "rocky", "ready 2 rumble"],
    mots: ["boxe", "boxing", "combat", "sport"] },
  { si: ["ssx", "snowboard", "amped", "skiing", "alpine", "ski"],
    mots: ["snowboard", "ski", "glisse", "neige", "sport"] },
  { si: ["tony hawk", "skate", "thps"],
    mots: ["skate", "skateboard", "glisse", "sport"] },
  { si: ["olympic", "athens 2004", "beijing 2008", "track and field"],
    mots: ["jeux olympiques", "athletisme", "sport"] },
  { si: ["surf", "kelly slater"],
    mots: ["surf", "glisse", "sport"] },

  /* ----- Voitures et motos ----- */
  { si: ["gran turismo", "need for speed", "burnout", "midnight club", "colin mcrae", "dirt", "rally", "wrc", "ridge racer",
         "toca", "juiced", "flatout", "test drive", "formula one", "f1", "race driver", "tokyo xtreme racer", "initial d",
         "street racing", "racing", "gt legends", "outrun", "wangan", "forza", "crazy taxi", "need for", "sega rally", "enthusia"],
    mots: ["course", "courses", "racing", "voiture", "voitures", "auto", "conduite", "pilote"] },
  { si: ["moto gp", "motogp", "tourist trophy", "motocross", "mx", "sx", "superbike", "moto racer"],
    mots: ["moto", "motos", "course", "racing"] },

  /* ----- Combat / baston ----- */
  { si: ["tekken", "soulcalibur", "mortal kombat", "street fighter", "king of fighters", "virtua fighter", "dead or alive",
         "guilty gear", "blazblue", "bloody roar", "versus", "budokai", "tenkaichi", "ultimate ninja", "fighting", "fighter",
         "capcom vs", "garou", "bushido blade", "primal rage", "kombat"],
    mots: ["combat", "baston", "bagarre", "fighting", "versus"] },

  /* ----- Tir, guerre, action ----- */
  { si: ["call of duty", "medal of honor", "battlefield", "socom", "conflict desert storm", "rainbow six", "ghost recon",
         "killzone", "timesplitters", "goldeneye", "007", "red faction", "men of valor", "brothers in arms", "ghost recon"],
    mots: ["fps", "tir", "guerre", "soldat", "militaire", "arme", "armes"] },
  { si: ["grand theft auto", "driv3r", "true crime", "mafia", "godfather", "scarface", "getaway", "bully", "urban reign"],
    mots: ["gta", "crime", "gangster", "mafia", "ville", "monde ouvert", "open world"] },
  { si: ["metal gear", "tenchu", "hitman", "splinter cell", "syphon filter", "stealth"],
    mots: ["infiltration", "furtivite", "stealth", "espion", "agent"] },
  { si: ["god of war", "devil may cry", "ninja gaiden", "onimusha", "prince of persia", "castlevania", "legacy of kain", "bayonetta", "darksiders", "hack"],
    mots: ["action", "hack and slash", "aventure"] },
  { si: ["god of war"], mots: ["kratos", "spartiate", "grec", "mythologie"] },
  { si: ["tomb raider"], mots: ["lara croft", "archeologue", "aventure"] },
  { si: ["metal gear"], mots: ["snake", "solid snake", "konami", "kojima"] },
  { si: ["hitman"], mots: ["agent 47", "tueur"] },
  { si: ["prince of persia"], mots: ["prince", "perse", "plateforme"] },
  { si: ["samurai", "onimusha", "ninja gaiden", "tenchu", "sengoku", "kessen", "dynasty warriors", "warriors orochi"],
    mots: ["samourai", "ninja", "japon", "japonais", "musou"] },
  { si: ["red dead", "darkwatch", "gun", "wild arms", "western"],
    mots: ["western", "cowboy"] },

  /* ----- Horreur ----- */
  { si: ["resident evil", "silent hill", "fatal frame", "forbidden siren", "project zero", "obscure", "rule of rose",
         "haunting ground", "clock tower", "dino crisis", "evil dead", "siren", "zombie"],
    mots: ["horreur", "zombie", "zombies", "peur", "survival", "epouvante", "fantome"] },
  { si: ["resident evil"], mots: ["capcom", "umbrella", "raccoon"] },

  /* ----- RPG, aventure ----- */
  { si: ["final fantasy", "dragon quest", "kingdom hearts", "tales of", "persona", "shin megami", "xenosaga", "star ocean", "suikoden",
         "dark cloud", "dark chronicle", "valkyrie profile", "grandia", "rogue galaxy", "atelier", "disgaea", "wild arms", "digital devil",
         "growlanser", "rpg", "ys", "fable", "radiata", "odin sphere", "okami", "ookami", "shadow hearts", "xenogears"],
    mots: ["rpg", "jrpg", "jeu de role", "role", "aventure"] },
  { si: ["final fantasy"], mots: ["ff", "square", "chocobo", "fantasy"] },
  { si: ["kingdom hearts"], mots: ["disney", "sora", "riku", "roxas", "square"] },
  { si: ["dragon quest"], mots: ["dq", "slime", "square enix"] },

  /* ----- Plateforme, mascottes ----- */
  { si: ["crash bandicoot", "spyro", "jak ", "jak and daxter", "ratchet", "sly cooper", "rayman", "sonic", "klonoa", "ape escape",
         "pac man", "tak ", "psychonauts", "prince of persia", "mega man", "rockman", "megaman", "sly 2", "sly 3", "daxter", "bomberman"],
    mots: ["plateforme", "platformer", "mascotte", "aventure"] },
  { si: ["crash bandicoot"], mots: ["bandicoot", "marsupial", "crash"] },
  { si: ["spyro"], mots: ["dragon", "dragonnet"] },
  { si: ["sonic"], mots: ["hedgehog", "herisson", "sega"] },
  { si: ["sly cooper", "sly 2", "sly 3"], mots: ["raton laveur", "voleur"] },
  { si: ["mega man", "rockman", "megaman"], mots: ["robot", "capcom"] },

  /* ----- Films, dessins animés, licences ----- */
  { si: ["star wars", "lego star wars", "clone wars", "revenge of the sith", "jedi", "battlefront", "bounty hunter", "force unleashed", "republic commando"],
    mots: ["star wars", "anakin", "obi wan", "skywalker", "luke", "leia", "han solo", "yoda", "vader", "vador", "jedi", "sith",
           "clone", "clones", "padme", "palpatine", "empire", "republique", "lucasarts", "sabre laser", "film"] },
  { si: ["harry potter"],
    mots: ["hogwarts", "poudlard", "sorcier", "magie", "ron", "hermione", "dumbledore", "voldemort", "quidditch", "film"] },
  { si: ["dragon ball", "budokai", "tenkaichi", "dbz"],
    mots: ["goku", "sangoku", "vegeta", "saiyan", "manga", "anime", "dbz"] },
  { si: ["naruto"], mots: ["sasuke", "ninja", "konoha", "manga", "anime", "ultimate ninja"] },
  { si: ["one piece"], mots: ["luffy", "pirate", "pirates", "manga", "anime"] },
  { si: ["bleach"], mots: ["ichigo", "manga", "anime", "shinigami"] },
  { si: ["saint seiya"], mots: ["chevaliers du zodiaque", "manga", "anime"] },
  { si: ["spider man", "spiderman", "ultimate spider"], mots: ["araignee", "marvel", "peter parker", "super heros", "superhero", "film"] },
  { si: ["marvel", "x men", "xmen", "avengers", "ultimate alliance", "hulk", "fantastic four", "iron man", "punisher", "ghost rider", "blade"],
    mots: ["marvel", "super heros", "superhero", "comics"] },
  { si: ["batman", "superman", "justice league", "dc "], mots: ["dc", "super heros", "superhero", "comics"] },
  { si: ["batman"], mots: ["chauve souris", "dark knight", "gotham"] },
  { si: ["disney", "pixar", "finding nemo", "monsters inc", "toy story", "incredibles", "cars", "ratatouille", "wall e", "lilo", "tarzan",
         "hercules", "lion king", "aladdin", "cinderella", "bolt", "chicken little", "the princess and the frog"],
    mots: ["disney", "pixar", "dessin anime", "enfants", "film"] },
  { si: ["simpsons"], mots: ["homer", "bart", "marge", "dessin anime"] },
  { si: ["shrek", "madagascar", "kung fu panda", "shark tale", "bee movie", "dreamworks", "monsters vs aliens"],
    mots: ["dreamworks", "dessin anime", "enfants", "film"] },
  { si: ["lego"], mots: ["lego", "briques", "construction", "enfants"] },
  { si: ["spongebob", "sponge bob", "scooby", "ben 10", "teenage mutant", "tmnt", "barbie", "bratz", "dora", "winnie", "fairly odd", "danny phantom",
         "jimmy neutron", "rugrats", "nickelodeon", "cartoon", "looney"],
    mots: ["dessin anime", "enfants", "cartoon"] },
  { si: ["spongebob", "sponge bob"], mots: ["eponge", "bob l eponge"] },
  { si: ["teenage mutant", "tmnt"], mots: ["tortues ninja", "tortue", "ninja"] },
  { si: ["lord of the rings", "hobbit"], mots: ["seigneur des anneaux", "frodon", "gandalf", "aragorn", "film"] },
  { si: ["pirates of the caribbean"], mots: ["pirates des caraibes", "pirate", "jack sparrow", "film"] },
  { si: ["matrix"], mots: ["neo", "trinity", "film"] },
  { si: ["james bond", "007", "goldeneye", "nightfire", "everything or nothing", "from russia"], mots: ["james bond", "bond", "agent secret", "espion", "film"] },
  { si: ["godzilla", "king kong", "terminator", "transformers", "ghostbusters", "jurassic", "alien", "predator", "rocky"],
    mots: ["film", "monstre"] },
  { si: ["yu gi oh", "yugioh", "digimon", "pokemon", "duel"], mots: ["cartes", "monstres", "manga", "anime"] },
  { si: ["gundam", "armored core", "zone of the enders", "mobile suit", "front mission"], mots: ["robot", "robots", "mecha"] },

  /* ----- Musique, party, famille ----- */
  { si: ["singstar", "karaoke"], mots: ["karaoke", "chant", "chanter", "musique", "soiree"] },
  { si: ["guitar hero", "rock band", "rockband", "guitar", "rock revolution"], mots: ["guitare", "musique", "rythme", "rock", "soiree"] },
  { si: ["dance dance revolution", "ddr", "dancing stage", "just dance", "dance", "hip hop dance", "get on da mic"],
    mots: ["danse", "tapis de danse", "musique", "rythme", "soiree"] },
  { si: ["eyetoy"], mots: ["camera", "soiree", "famille"] },
  { si: ["buzz", "who wants to be a millionaire", "trivial pursuit", "scene it", "quiz"], mots: ["quiz", "question", "questions", "culture generale", "soiree", "famille"] },
  { si: ["monopoly", "scrabble", "cluedo", "uno", "risk", "yahtzee", "mah jong", "mahjong", "poker", "casino", "texas", "card"],
    mots: ["societe", "jeu de societe", "cartes", "famille"] },
  { si: ["tetris", "puzzle", "bust a move", "puyo", "lumines", "bejeweled", "zuma", "columns", "mr driller", "gradius"], mots: ["puzzle", "reflexion", "casse tete"] },

  /* ----- Gestion, stratégie, simulation ----- */
  { si: ["sims", "singles", "tycoon", "sim city", "simcity", "rollercoaster", "roller coaster", "theme park", "theme hospital", "zoo", "farm", "football manager", "championship manager", "railroad"],
    mots: ["simulation", "gestion", "construction", "vie"] },
  { si: ["age of empires", "civilization", "command and conquer", "total war", "strategy", "tactics", "advance wars", "fire emblem", "romance of the three", "nobunaga", "sangokushi"],
    mots: ["strategie", "tactique", "guerre"] },
  { si: ["fishing", "bass", "hunting", "deer hunter", "cabela", "big game", "safari"], mots: ["peche", "chasse", "nature", "pecheur"] },
  { si: ["farming", "tractor", "truck", "trucker", "bus", "flight", "airline", "pilot", "ace combat", "afterburner"],
    mots: ["simulation", "vehicule"] },
  { si: ["ace combat", "flight", "airline", "afterburner", "air", "pilot"], mots: ["avion", "avions", "aviation", "pilote", "vol"] },

  /* ----- Nintendo et Wii (les règles ci-dessus servent déjà pour les jeux Wii) ----- */
  { si: ["mario", "luigi", "yoshi", "wario", "peach", "toad", "bowser", "waluigi"],
    mots: ["mario", "plombier", "nintendo", "moustache", "champignon"] },
  { si: ["zelda", "link's"], mots: ["zelda", "link", "hyrule", "aventure", "epee", "nintendo"] },
  { si: ["metroid", "samus"], mots: ["metroid", "samus", "espace", "chasseuse de primes", "nintendo"] },
  { si: ["kirby", "pikmin", "donkey kong", "animal crossing", "star fox", "f zero", "smash bros", "pokepark", "pokemon", "punch out"],
    mots: ["nintendo"] },
  { si: ["kirby"], mots: ["kirby", "boule rose", "plateforme"] },
  { si: ["donkey kong"], mots: ["singe", "gorille", "plateforme"] },
  { si: ["animal crossing"], mots: ["village", "animaux", "detente", "famille"] },
  { si: ["smash bros"], mots: ["combat", "baston", "crossover"] },
  { si: ["wii sports", "wii play", "wii party", "wii fit", "wii music", "mario party", "carnival games", "sports island", "big family", "rabbids"],
    mots: ["famille", "party", "soiree", "entre amis"] },
  { si: ["wii fit", "zumba", "your shape", "gym", "yoga", "fitness", "biggest loser", "jillian michaels"],
    mots: ["fitness", "sport", "gym", "forme", "balance board"] },
  { si: ["cooking mama", "gourmet", "cooking", "chef"], mots: ["cuisine", "cuisiner", "recette"] },
  { si: ["rabbids", "raving"], mots: ["lapins cretins", "lapins", "party", "ubisoft"] },
  { si: ["epic mickey", "disney", "mickey"], mots: ["disney", "mickey", "famille", "enfants"] },
  { si: ["skylanders", "disney infinity"], mots: ["figurines", "famille", "enfants"] }
];

/* ---------------------------------------------------------------------
   Le moteur : on transforme les règles en un petit dictionnaire facile
   à utiliser, puis MotsCles.de(titre) renvoie les mots-clés d'un titre.
   --------------------------------------------------------------------- */

const MotsCles = {
  _cache: new Map(),   // titre normalisé -> mots-clés (pour ne pas refaire le calcul)

  /* Les mots-clés d'un titre, sous la forme d'UN texte : " catch lutte wrestling ..."
     (avec un espace devant chaque mot, ça permet de tester "commence un mot" avec
     includes(" " + mot), comme pour les titres dans Catalogue.chercher). */
  de(titre) {
    const cle = normaliser(titre);
    if (this._cache.has(cle)) return this._cache.get(cle);

    const espace = " " + cle + " ";
    const ensemble = new Set();   // Set = pas de doublons
    for (const regle of REGLES_MOTS_CLES) {
      // une règle s'applique si UN de ses motifs "si" apparaît dans le titre
      const applique = regle.si.some(motif => {
        const m = normaliser(motif);
        if (!m) return false;
        // motif court : mot entier. Motif long : début de mot.
        return m.length <= 3 ? espace.includes(" " + m + " ") : espace.includes(" " + m);
      });
      if (!applique) continue;
      for (const mot of regle.mots) {
        for (const morceau of normaliser(mot).split(" ")) ensemble.add(morceau);
      }
    }
    const texte = ensemble.size ? " " + [...ensemble].join(" ") : "";
    this._cache.set(cle, texte);
    return texte;
  },

  /* Est-ce qu'un mot tapé (ex. "catch") correspond à un mot-clé de ces tags ?
     On exige 3 lettres minimum : sinon "a" trouverait presque tout. */
  contient(tags, mot) {
    return mot.length >= 3 && tags.includes(" " + mot);
  }
};

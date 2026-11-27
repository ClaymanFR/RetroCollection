/* =====================================================================
   populaires.js — le top 100 des jeux les plus populaires (PS2 et Wii)
   ---------------------------------------------------------------------
   Le catalogue (catalogue.js) ne contient QUE des noms de fichiers
   d'images : aucune info de ventes ni de popularité. Alors cette liste est
   écrite à la main, du plus populaire au moins populaire. C'est un classement
   "éditorial" qui mélange les jeux les plus vendus et les plus cultes, pas une
   statistique officielle : change l'ordre ou ajoute des jeux comme tu veux !

   Chaque ligne est une RECHERCHE (quelques mots du titre). Au démarrage,
   on cherche chaque ligne dans le catalogue pour retrouver le vrai jeu et sa
   jaquette : on n'a pas besoin de connaître le nom exact du fichier, et si un
   jeu est introuvable, on passe simplement au suivant.

   Astuce : si une recherche tombe sur le mauvais jeu, ajoute des mots du titre
   pour la rendre plus précise (voir "Jak and Daxter" plus bas).

   La liste contient plus de 100 lignes exprès : s'il en manque quelques-unes
   dans le catalogue, on arrive quand même à 100.
   ===================================================================== */

const POPULAIRES_PS2 = [
  "Grand Theft Auto San Andreas",
  "Grand Theft Auto Vice City",
  "Gran Turismo 3",
  "Gran Turismo 4",
  "Grand Theft Auto III",
  "Final Fantasy X",
  "Kingdom Hearts",
  "Metal Gear Solid 3",
  "Resident Evil 4",
  "God of War",
  "Need for Speed Underground 2",
  "Kingdom Hearts II",
  "Tekken 5",
  "Metal Gear Solid 2 Sons of Liberty",
  "Shadow of the Colossus",
  "Devil May Cry",
  "Jak and Daxter The Precursor Legacy",   // sans la suite de mots, on tombait sur "The Lost Frontier"
  "Ratchet Clank",
  "Tony Hawk Pro Skater 3",
  "Final Fantasy XII",
  "Burnout 3 Takedown",
  "Ookami",   // le catalogue écrit le titre japonais "Ookami"
  "Silent Hill 2",
  "Dragon Quest VIII Journey of the Cursed King",
  "Sly Cooper",
  "Prince of Persia Sands of Time",
  "Ico",
  "Resident Evil Code Veronica",
  "God of War II",
  "Devil May Cry 3",

  /* ----- du 31e au 100e jeu (la fin de la liste sert de réserve si certains ne sont pas dans le catalogue) ----- */
  "Need for Speed Most Wanted",
  "Need for Speed Underground",
  "Burnout Revenge",
  "Grand Theft Auto Liberty City Stories",
  "Pro Evolution Soccer 6",
  "Tekken 4",
  "Ratchet Clank Going Commando",
  "Ratchet Clank Up Your Arsenal",
  "Jak II",
  "Jak 3",
  "Sly 2 Band of Thieves",
  "Resident Evil Outbreak",
  "Silent Hill 3",
  "Tony Hawk Underground",
  "Spider Man 2",
  "Star Wars Battlefront",
  "LEGO Star Wars The Video Game",
  "Harry Potter and the Prisoner of Azkaban",
  "Guitar Hero",
  "Guitar Hero III",
  "SingStar",
  "Sonic Heroes",
  "Crash Bandicoot The Wrath of Cortex",
  "Spyro A Hero's Tail",
  "Dragon Ball Z Budokai 3",
  "Dragon Ball Z Budokai Tenkaichi 3",
  "Naruto Ultimate Ninja",
  "Soulcalibur II",
  "Tekken Tag Tournament",
  "Mortal Kombat Deception",
  "Mortal Kombat Armageddon",
  "Def Jam Fight for NY",
  "WWE SmackDown Here Comes the Pain",
  "WWE SmackDown vs Raw 2007",
  "Fight Night Round 3",
  "Max Payne",
  "Bully",
  "Manhunt",
  "The Warriors",
  "The Godfather",
  "True Crime Streets of LA",
  "Hitman Blood Money",
  "Splinter Cell Chaos Theory",
  "Prince of Persia Warrior Within",
  "Prince of Persia The Two Thrones",
  "Tomb Raider Legend",
  "Call of Duty 3",
  "Medal of Honor Frontline",
  "TimeSplitters Future Perfect",
  "SOCOM II",
  "Midnight Club 3",
  "SSX 3",
  "Colin McRae Rally 2005",
  "TOCA Race Driver 3",
  "Katamari Damacy",
  "Viewtiful Joe",
  "Psychonauts",
  "Castlevania Lament of Innocence",
  "Onimusha Warlords",
  "Onimusha 3",
  "Dynasty Warriors 4",
  "Final Fantasy X-2",
  "Persona 4",
  "Persona 3",
  "Shin Megami Tensei Nocturne",
  "Xenosaga Episode I",
  "Star Ocean Till the End of Time",
  "Dark Cloud 2",
  "Rogue Galaxy",
  "Tales of the Abyss",
  "Disgaea Hour of Darkness",
  "Odin Sphere",
  "Suikoden V",
  "Rayman 3",
  "The Sims 2",
  "The Simpsons Hit Run",
  "Ape Escape 2",
  "Ace Combat 5",
  "Zone of the Enders The 2nd Runner",
  "Gradius V",
  "Shadow Hearts Covenant",
  "Resident Evil Dead Aim",
  "Devil May Cry 2",
  "Metal Gear Solid 3 Subsistence",
  "Marvel vs Capcom 2",
  "Capcom vs SNK 2",
  "Virtua Fighter 4",
  "Dead or Alive 2",
  "Need for Speed Carbon",
  "Gran Turismo 4 Prologue",
  "Kingdom Hearts Final Mix",
  "Okami",
  "Midnight Club 2",
  "Medal of Honor European Assault",
  "Call of Duty Finest Hour",
  "Star Wars Bounty Hunter",
  "The Getaway",
  "Scarface",
  "Mercenaries",
  "Red Dead Revolver",
  "Rainbow Six 3",
  "Ghost Recon Advanced Warfighter",
  "Killzone",
  "Sly 3 Honor Among Thieves",
  "Dragon Quest V",
  "Valkyrie Profile 2",
  "Grandia III",
  "Silent Hill 4",
  "Fatal Frame",
  "Shadow of Rome",
  "God Hand",
  "Gitaroo Man",
  "Parappa the Rapper 2",
  "Burnout 2 Point of Impact",
  "FIFA Street",
  "NBA Street Vol 2",
  "Tiger Woods PGA Tour 2005"
];

/* Les listes par console. POPULAIRES_WII vient de populaires-wii.js (chargé avant ce fichier). */
const LISTES_POPULAIRES = { ps2: POPULAIRES_PS2, wii: POPULAIRES_WII };

const Populaires = {
  nombre: 100,
  _cache: null,
  _pourCatalogue: null,

  /* La liste des jeux du catalogue, dans l'ordre de popularité (max 100).
     On ne la calcule qu'une fois (un "cache") : tant que le catalogue est le même,
     on réutilise le résultat. */
  liste() {
    if (!Catalogue.pret) return [];
    if (this._cache && this._pourCatalogue === Catalogue.jeux) return this._cache;

    const jeux = [];
    const dejaVus = new Set();   // Set = un ensemble sans doublons
    for (const recherche of LISTES_POPULAIRES[Machine.id]) {   // la liste de la console active
      // chercher() met en premier les titres qui commencent comme la recherche,
      // puis les plus courts : le premier résultat est donc le bon jeu
      // ("God of War" avant "God of War II").
      const [jeu] = Catalogue.chercher(recherche, 1);
      if (jeu && !dejaVus.has(jeu.cle)) {
        dejaVus.add(jeu.cle);
        jeux.push(jeu);
      }
      if (jeux.length === this.nombre) break;
    }
    this._cache = jeux;
    this._pourCatalogue = Catalogue.jeux;
    return jeux;
  }
};

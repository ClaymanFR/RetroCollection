# RetroCollection — ma collection de jeux (PS2 et Wii)

Un site pour suivre tes jeux physiques, **PS2 et Wii** : boîtiers en 3D qu'on peut faire tourner et retourner, recherche dans tout le catalogue de la console, fiche de chaque exemplaire (état, prix, statut, notes). Un bouton **PS2 / Wii** en haut de la page change de console : chacune a sa collection, sa wishlist, son catalogue et son thème visuel.

## Le site en ligne

**https://claymanfr.github.io/RetroCollection/** (hébergé gratuitement par **GitHub Pages**).

Chaque `git push` sur la branche `main` met le site en ligne à jour tout seul, en une ou deux minutes (on peut suivre ça dans l'onglet *Actions* du dépôt). Donc : on essaie d'abord avec Live Server, puis on publie avec `git push`.

**Si l'adresse du site change un jour** (autre nom de dépôt, nom de domaine à toi…), il faut la déclarer à trois endroits, sinon la connexion ou IGDB ne marchera plus :
1. la liste `ORIGINES` de la fonction IGDB (`supabase/functions/igdb/index.ts`), puis redéployer la fonction ;
2. Supabase → *Authentication → URL Configuration* : *Site URL* et *Redirect URLs* ;
3. Google Cloud → *Google Auth Platform → Branding* : page d'accueil, page de confidentialité et domaines autorisés.

La CSP d'`index.html` n'a pas besoin de changer : elle autorise `'self'`, c'est-à-dire « l'adresse où se trouve la page ».

Sur l'écran de connexion, Google affiche « Accéder à l'application …supabase.co » au lieu de « RetroCollection ». C'est normal : Google n'affiche le nom qu'après une vérification de la marque, impossible sans un domaine personnalisé chez Supabase (payant).

**Le « réveil » de Supabase.** L'offre gratuite met le projet en pause après 7 jours sans activité. La tâche GitHub Actions `.github/workflows/reveil-supabase.yml` appelle tous les 3 jours la fonction `ping()` de la base (définie dans `schema.sql`, elle répond juste 1 et ne lit aucune table) : le projet reste éveillé. On peut la lancer à la main depuis l'onglet *Actions* → *Réveil Supabase* → *Run workflow*. Si elle échoue, GitHub envoie un e-mail. Attention : GitHub désactive les tâches programmées d'un dépôt public après 60 jours sans commit. Un e-mail prévient, et il suffit de cliquer sur *Enable workflow* (ou de faire un `git push`).

Les règles de confidentialité sont dans `confidentialite.html` (Google les demande, le RGPD aussi). Mets-les à jour si le site se met à utiliser de nouvelles données ou un nouveau service.

## Lancer le site sur ton ordinateur (pour faire des essais)

Dans VS Code : clic droit sur `index.html` → *Open with Live Server*. Le site s'ouvre sur `http://127.0.0.1:5500` et se recharge tout seul à chaque fois que tu modifies un fichier.
Il faut passer par Live Server (et pas un double-clic sur `index.html`) pour que la connexion Google fonctionne.

Attention : chaque adresse a **son propre stockage** dans le navigateur. Ta collection sur `127.0.0.1:5500` et celle sur `github.io` ne sont pas les mêmes… sauf si tu es connecté : la synchronisation les remplit toutes les deux depuis la base en ligne.

## Comment c'est rangé

```
RetroCollection/
├── index.html        la structure de la page (en-tête, filtres, fenêtres)
├── css/style.css     toute l'apparence, dont le boîtier 3D
├── img/ps2-logo.png le logo PS2 en haut à gauche
├── img/wii-logo.svg le logo Wii (un SVG marche comme une image normale)
└── js/
    ├── consoles.js   les consoles (PS2, Wii) : dépôt des jaquettes, textes, console active
    ├── catalogue.js  récupère la liste de tous les jeux de la console + leurs jaquettes
    ├── mots-cles.js  des "tags" pour la recherche (catch → WWE, anakin → Star Wars…)
    ├── populaires-wii.js la liste des jeux Wii populaires (écrite à la main)
    ├── populaires.js le top 100 des jeux populaires (liste PS2 + choix de la liste selon la console)
    ├── dates-sortie.js les dates de sortie des jeux (pour le tri par date)
    ├── collection.js enregistre TES jeux (ajouter, modifier, supprimer)
    ├── boitier.js    fabrique un boîtier 3D et gère la rotation à la souris
    ├── fond.js       le décor animé : orbes lumineuses (PS2) ou bulles et vagues (Wii)
    ├── app.js        relie tout : affichage, boutons, formulaires
    ├── wishlist.js  la liste des jeux que tu cherches (brocantes)
    ├── echange.js   exporter / importer (.json, .csv, .txt)
    ├── recommandations.js  les jeux conseillés d'après ta collection
    ├── synchro.js   envoie ta collection en ligne et la fusionne entre tes appareils
    ├── igdb.js      les vraies infos des jeux (genre, éditeur, note…) venues d'IGDB
    └── compte.js    se connecter avec Google (via Supabase)
supabase/
├── schema.sql       la structure de la base de données (tables, sécurité)
└── functions/igdb/index.ts   la fonction serveur qui interroge IGDB (garde le secret Twitch)
```

Les scripts sont chargés dans cet ordre dans `index.html`, et chacun utilise ce que les précédents ont défini. Ils ne sont pas en `type="module"` (la façon moderne de découper du JS) parce que les modules ne fonctionnent pas quand on ouvre la page en double-cliquant (adresse en `file://`).

## Les idées importantes, fichier par fichier

### 1. D'où viennent les jeux et les jaquettes ? (`catalogue.js`)

Personne n'a tapé à la main la liste des 4 000 jeux PS2 (ni des 2 000 jeux Wii). Le projet **libretro-thumbnails** (celui qu'utilise RetroArch) range sur GitHub une image de jaquette par jeu et par région, avec **un dépôt par console**. Le nom de chaque image contient le titre et la région, par exemple `Ico (Europe) (En,Fr,De,Es,It).png`.

Le site demande donc à l'**API de GitHub** la liste des fichiers de ce dossier avec `fetch()`, ce qui fait 3 requêtes. Ensuite :
- il **découpe** chaque nom de fichier pour en tirer le titre et les tags entre parenthèses (`analyserNom`, avec des expressions régulières) ;
- il **regroupe** les versions d'un même jeu (Europe, France, USA…) avec une `Map` ;
- il **garde la liste en cache** 30 jours dans le `localStorage`, parce que GitHub limite à 60 requêtes par heure.

L'image d'une jaquette est simplement une URL vers ce fichier sur GitHub (`urlJaquette`).

Pour la Wii, le dépôt contient aussi les jeux à **télécharger** (Virtual Console, WiiWare), des démos, des mises à jour… Ce ne sont pas des disques qu'on peut posséder : on ignore les fichiers qui portent ces tags (`exclure` dans `consoles.js`). Il reste environ 2 100 jeux.

⚠ À propos des images : elles sont hébergées par ce projet communautaire, mais les jaquettes appartiennent à leurs éditeurs. C'est sans souci pour un usage perso en local ; si tu mets le site en ligne publiquement, il faudra y repenser (les images ne sont pas à toi).

👉 À regarder : `async` / `await`. Une requête réseau prend du temps, et `await` permet d'attendre la réponse sans bloquer la page.

### 2. Enregistrer ta collection (`collection.js`)

Le `localStorage` est un petit espace de stockage que chaque navigateur donne aux pages. Il ne stocke que du **texte**, donc :
- pour enregistrer : `JSON.stringify(tableau)` → texte ;
- pour relire : `JSON.parse(texte)` → tableau.

C'est l'équivalent d'une table avec une ligne par jeu et les colonnes `id`, `titre`, `etat`, `statut`, `prix`… (le format complet est en commentaire en haut du fichier). Ça rappelle ton cours de modélisation de base de données.

⚠ Les données restent dans **ce navigateur sur ce PC**. Si tu vides les données du navigateur, elles disparaissent. Clique sur **Exporter** de temps en temps pour avoir une sauvegarde `.json`. La sauvegarde contient ta collection **et** ta wishlist **de la console affichée** (`collection-ps2-…json` ou `collection-wii-…json`). Une sauvegarde Wii est refusée si tu es sur la PS2 (et inversement), pour ne rien mélanger. Les anciennes sauvegardes (un simple tableau de jeux, sans console indiquée) sont considérées comme des sauvegardes PS2.

### 3. Le boîtier en 3D (`style.css` section 4 + `boitier.js`)

Ce n'est pas un moteur 3D, c'est du **CSS 3D**. Un boîtier, ce sont 6 `<div>` (recto, verso, tranche, charnière, dessus, dessous) :
- `perspective` sur le parent = la distance entre ton œil et l'objet ;
- `transform-style: preserve-3d` = les enfants restent en 3D au lieu d'être aplatis ;
- chaque face est **tournée** puis **poussée** à sa place. Par exemple, le verso fait `rotateY(180deg) translateZ(épaisseur / 2)`.

Les dimensions reprennent celles d'un vrai boîtier PS2 (135 × 190 × 14 mm) : `--h` et `--d` sont calculés à partir de `--w` avec `calc()`.

Le JavaScript ne fait presque rien : il change deux **variables CSS**, `--rx` et `--ry` (les angles), quand tu bouges la souris (`pointermove`). Le bouton *Retourner* ajoute 180° à `--ry`, et la `transition` CSS crée l'animation.

👉 Expérience à faire : dans les outils développeur (F12), sélectionne un `.boitier__corps` et change `--ry` à la main.

**Le sens des angles.** Avec `rotateY`, un angle *positif* éloigne le côté droit et rapproche le côté gauche : on voit donc la tranche (à gauche). Un angle *négatif* montre la charnière noire (à droite). Le boîtier au repos est tourné de `REPOS.ry = 26°` (constante en haut de la section « Interactions » de `boitier.js`), et l'inclinaison à la souris ajoute ±18° autour de cet angle. Avant, une erreur de ma part avait mis le repos à −14° : on voyait la charnière au lieu de la tranche, et l'inclinaison n'était pas symétrique. Si tu veux une inclinaison strictement symétrique autour de la face, mets `ry: 0`, mais tu ne verras plus la tranche au repos.

**La tranche (`.face--tranche`).** Fond très sombre, légèrement teinté par la couleur de la jaquette, avec un trait de cette couleur sous « PS2 » et le titre écrit à la verticale (`writing-mode: vertical-rl`). Pour trouver la couleur, `boitier.js` dessine l'image en 24 × 34 pixels dans un `<canvas>`, lit les pixels avec `getImageData()` et calcule la teinte dominante (`moyenneColoree`). Une teinte est un angle, donc on ne fait pas une moyenne simple mais une somme de vecteurs (cos, sin). Le résultat est envoyé au CSS par 2 variables (`--sh`, `--ss`) et gardé dans le `localStorage`. Le navigateur n'autorise cette lecture que si GitHub l'autorise (CORS) ; sinon la tranche utilise une teinte déduite du titre.

**Le logo en haut à gauche.** Chaque console a son fichier de logo (`img/ps2-logo.png`, `img/wii-logo.svg`, indiqués dans `consoles.js`) ; un SVG marche comme un PNG. Au changement de console, `majLogo()` (dans `app.js`) essaie de le charger avec `new Image()` : `onload` ne se déclenche que si le fichier existe, et dans ce cas la classe `.logo--png` remplace le logo de secours (le carré qui tourne, ou la pastille « Wii » dessinée en CSS). L'adresse de l'image est donnée au CSS par une variable `--logo` ; il faut l'écrire en adresse complète (`new URL(...)`), parce qu'une adresse relative dans une variable CSS se lit depuis `css/style.css` et pas depuis la page. L'effet 3D vient de trois choses dans `style.css` : `perspective()` pour l'incliner, deux copies assombries empilées derrière lui (`translateZ` négatif) pour lui donner de l'épaisseur, et la propriété `translate` pour le léger flottement (elle s'ajoute à `transform` sans l'écraser). Le JavaScript change `--lx` et `--ly` pour qu'il se tourne vers la souris, sans jamais faire un tour complet.

**Le dos du boîtier.** Son fond est une capture d'écran du jeu, prise dans le dossier `Named_Snaps` du même dépôt GitHub (même nom de fichier que la jaquette), à 40 % d'opacité sur un dégradé sombre. Il existe une capture pour environ 92 % des jeux : sinon on utilise la jaquette, et si elle manque aussi il reste le fond dégradé (`gererFondDos`). L'image n'est chargée que dans la grande fiche (`creerBoitier(jeu, true)`), pour ne pas doubler le nombre d'images téléchargées dans la liste.

### 4. Afficher la page (`app.js`)

Le principe est toujours le même : **les données d'abord, l'affichage ensuite**. Quand quelque chose change (ajout, filtre, modification), on met à jour `Collection.jeux`, puis on rappelle `afficherCollection()`, qui vide la zone et la reconstruit.

👉 Sécurité : tout texte qui vient de l'utilisateur ou d'internet passe par `esc()` avant d'être mis dans du HTML. Sans ça, un titre contenant `<script>` serait exécuté comme du code : c'est une faille appelée XSS.

### 5. Le décor animé (`fond.js`)

Les orbes en bas de l'écran sont dessinées dans un `<canvas>`, une zone où le JavaScript dessine pixel par pixel. Chaque trio est formé de 3 orbes qui suivent une courbe en **sinus** (une vague), décalées d'un tiers de tour (2π/3) : leurs courbes se croisent sans arrêt, comme une tresse. Tout tient dans une formule, `position(trio, i, t)`, qui donne la place d'une orbe à l'instant `t`. La traîne se dessine avec la même formule, à des instants un peu plus anciens : on relie ces points par un trait dont l'épaisseur et l'opacité tombent à zéro. Chaque orbe a sa couleur (blanc, bleu, vert, rouge, violet), comme dans le menu de la console. Le cosinus de la phase sert de profondeur : une orbe « devant » est plus grande et plus lumineuse.

Trois astuces à retenir : l'orbe est dessinée **une seule fois** dans un petit canvas (le *sprite*) puis recopiée avec `drawImage()` (beaucoup plus rapide que de recalculer un dégradé à chaque image) ; `globalCompositeOperation = "lighter"` additionne les couleurs, donc ça brille plus fort quand deux orbes se superposent ; et `requestAnimationFrame` rappelle la fonction avant chaque image affichée. Si ton système demande « moins d'animations » (`prefers-reduced-motion`), le fond reste une image fixe.

👉 À essayer : dans `TRIOS` (en haut du fichier), change `y`, `amp`, `vitesse` ou `couleurs` d'un trio, ou `EPAISSEUR` pour la traîne pour voir l'effet.

### 6. La wishlist (`wishlist.js`)

Le bouton **★ Wishlist** (à gauche d'Exporter) ouvre une fenêtre pour lister les jeux que tu cherches, par exemple pour une brocante. Tu cherches un jeu dans le catalogue, tu cliques sur **+ Wishlist**, puis tu peux noter un **prix max** et une **note** (version voulue, état…). Tu peux aussi remplir la wishlist depuis la fenêtre « Ajouter un jeu » : une étoile ☆ apparaît sur chaque jaquette au survol (un clic l'ajoute, un second l'enlève), et le bouton **★ Wishlist** de la fiche d'un jeu le note sans l'ajouter à ta collection. L'étoile est un bouton placé *à côté* de la carte et pas dedans, parce qu'un bouton ne peut pas en contenir un autre en HTML. Quand tu le trouves, **Trouvé !** le retire de la liste et l'ajoute à ta collection ; tu n'as plus qu'à ouvrir sa fiche pour noter le prix payé. **Copier la liste** met la liste en texte dans le presse-papiers, pratique pour la coller dans une note de téléphone.

Côté code, c'est le même principe que `collection.js` : un objet `Wishlist` qui garde un tableau et l'enregistre dans le `localStorage` (clé `suiviPs2.wishlist`), plus les fonctions qui dessinent la fenêtre. Deux détails à retenir : le fichier est chargé **après** `app.js` parce qu'il réutilise ses fonctions (`$`, `ouvrirFenetre`, `notifier`), et la sauvegarde contient aussi la wishlist (voir la section 14 : les anciennes sauvegardes s'importent toujours).

### 7. Le top 100 des jeux populaires (`populaires.js`, `populaires-wii.js`)

Quand la recherche est vide dans la fenêtre « Ajouter un jeu », on affiche les jeux les plus populaires **de la console active**, numérotés : les 30 premiers d'abord, puis le bouton **Afficher 20 de plus** en ajoute 20 à chaque clic, jusqu'au 100e. Ça repart à 30 à chaque ouverture de la fenêtre. Le catalogue ne contient aucune donnée de ventes (ce sont seulement des noms de fichiers d'images), donc le classement est une **liste écrite à la main** (`POPULAIRES_PS2` dans `populaires.js`, `POPULAIRES_WII` dans `populaires-wii.js`), un mélange de jeux très vendus et de jeux cultes : ce n'est pas une statistique officielle. Il n'y a pas de populaires dans la wishlist, où la liste des jeux voulus a besoin de la place.

Chaque ligne de la liste est une *recherche* (quelques mots du titre), pas un nom de fichier. Au démarrage, on la lance avec `Catalogue.chercher()` pour retrouver le vrai jeu et sa jaquette. Si un jeu est introuvable ou en double, on passe au suivant : la liste contient plus de 100 lignes pour arriver quand même à 100. Si une recherche tombe sur le mauvais jeu (par exemple « Jak and Daxter » donnait « The Lost Frontier »), ajoute des mots du titre pour la préciser. Tu peux aussi réordonner la liste ou y ajouter tes jeux préférés.

Côté code, le bouton (`ajouterBoutonPlus()` dans `app.js`) **ajoute** les cartes suivantes à la suite au lieu de tout redessiner : la liste ne remonte donc pas en haut et on reste là où on était. `etat.nbPopulaires` retient combien de jeux sont affichés.

`LISTES_POPULAIRES` choisit la bonne liste selon `Machine.id`.

Un détail vu au passage : dans les noms de fichiers du dépôt, le `&` est remplacé par un `_` (« Ratchet _ Clank »). `analyserNom()` le remet pour l'affichage.

### 8. Les mots-clés de recherche (`mots-cles.js`)

Le catalogue ne connaît que les titres : taper « catch » ne trouvait donc pas *WWE SmackDown vs. Raw 2009*. `mots-cles.js` contient des **règles écrites à la main** : « si le titre contient `wwe` ou `smackdown`, le jeu répond aussi à `catch`, `lutte`… ». Résultat : « catch » trouve les jeux de WWE, « anakin » ceux de Star Wars, « foot » les FIFA et PES, « horreur » les Resident Evil et Silent Hill, etc. Ça marche dans la recherche du catalogue, dans la wishlist et dans le filtre de ta collection.

Côté code : au chargement du catalogue, `MotsCles.de(titre)` calcule les mots-clés de chaque jeu (en ~30 ms pour les 4 700 jeux), et `Catalogue.chercher()` accepte un mot tapé s'il est le début d'un mot du titre **ou** d'un mot-clé. Les jeux dont le titre contient déjà ta recherche passent devant ceux trouvés seulement par mot-clé. Pour ajouter un mot-clé, complète la liste `mots` d'une règle ; pour une nouvelle série de jeux, ajoute une règle. Les règles ne couvrent que les séries et genres courants, pas les 4 700 jeux : c'est à compléter au fil du temps.

### 9. Les tris, les dates de sortie et la wishlist sur la page principale

**Les tris** (`TRIS` dans `app.js`) : ajoutés récemment / en premier, titre A → Z / Z → A, prix du plus cher / du moins cher, date de sortie récents / anciens d'abord. Chaque tri est une petite description (`cle` = la valeur à comparer, `sens` = croissant ou décroissant) et `comparateur()` en fabrique la fonction de comparaison que `sort()` attend. Un jeu sans valeur (pas de prix, pas de date connue) passe **toujours en dernier**, quel que soit le sens ; en cas d'égalité, on trie par titre.

**Les dates de sortie** (`dates-sortie.js`) : le catalogue n'en contient pas, elles viennent d'une autre base ouverte, [GameDB-PS2](https://github.com/niemasd/GameDB-PS2) (licence GPL v3). J'en ai gardé uniquement les dates, pour les jeux qu'on retrouve dans ton catalogue : environ 84 % des jeux ont une date, pas les éditions très locales ou obscures. Une date existe par région (Japon, USA, Europe) : `DatesSortie.de(titre, region)` prend celle de **ta** version, sinon la plus ancienne. Elle s'affiche dans la fiche d'un jeu (« Sortie : 22 mars 2002 »). Tu peux corriger ou ajouter une date à la main dans `DATES_SORTIE`. **Ces dates sont celles de la PS2 seulement** : sur la Wii, il n'y a pas de date de sortie et les deux tris par date sont cachés (`avecDates: false` dans `consoles.js`).

**La wishlist dans la collection** : les jeux recherchés s'affichent à la suite de tes jeux, grisés (classe CSS `carte--souhait`), avec une pastille « ★ Wishlist ». Le bouton **★ Wishlist** des filtres les affiche ou les cache (le choix est mémorisé), et ils disparaissent quand tu filtres par statut (un jeu qu'on n'a pas n'a pas de statut). Le filtre texte et les mots-clés marchent aussi sur eux. Un clic sur un jeu grisé ouvre la fenêtre wishlist. Pour que la page se redessine quand la wishlist change, `Wishlist.sauver()` lève un drapeau (`etat.souhaitsModifies`) et `fermerFenetres()` redessine la page à la fermeture de la fenêtre.

### 10. Plusieurs consoles : PS2 et Wii (`consoles.js`)

Le site fait exactement la même chose pour chaque console, donc au lieu de copier tout le code pour la Wii, on a **une fiche par console** dans `CONSOLES` (`consoles.js`) : le dépôt des jaquettes, le nom, le sigle écrit sur les boîtiers, les textes d'exemple, les tags de fichiers à ignorer… `Machine` est la **console active** : `Machine.id` (`"ps2"` ou `"wii"`), `Machine.cfg` (sa fiche) et `Machine.cle("collection")` (la clé du `localStorage`). Elle est mémorisée, donc on retrouve la même console à la prochaine visite.

Chaque console a **ses propres données** : `suiviPs2.collection` et `suiviPs2.wishlist` pour la PS2 (les anciennes clés, rien n'est perdu), `suiviPs2.wii.collection` et `suiviPs2.wii.wishlist` pour la Wii, et un cache de catalogue par console. Même chose pour les couleurs des tranches (`cleCouleur` dans `boitier.js`) : un jeu qui existe sur les deux consoles a le même nom de fichier, il ne faut pas mélanger.

`changerConsole()` dans `app.js` fait le changement : ferme les fenêtres, change `Machine`, met à jour les textes et le thème (`appliquerMachine()`), recharge la collection et la wishlist de la nouvelle console, puis lance le chargement de son catalogue. Si tu changes de console pendant que le catalogue charge, l'ancien résultat est jeté (`if (id !== Machine.id) return`).

👉 Pour **ajouter une console** : une fiche dans `CONSOLES`, une liste de jeux populaires, un thème dans `style.css`, et un bouton dans `index.html`.

### 11. Le thème Wii (`style.css` section 9, `fond.js`)

Quand on choisit la Wii, `appliquerMachine()` écrit `data-console="wii"` sur la balise `<html>`. Tout ce qui est sous `:root[data-console="wii"]` en CSS s'applique alors. L'astuce : presque toutes les couleurs du site passent par des **variables CSS** (`--texte`, `--panneau`, `--bleu`, `--champ-fond`…). Le thème Wii les redéfinit, et la page devient claire d'un coup, sans réécrire le reste. Les boutons deviennent des pilules (`--r-btn: 99px`) et la police est plus ronde (Nunito). Les boîtiers deviennent blancs (tranche claire teintée par la couleur de la jaquette, dos clair), et le logo est une petite pastille « Wii » dessinée en CSS : je n'ai pas copié le vrai logo.

Le fond est dessiné dans `fond.js` : `dessiner()` regarde `data-console` et appelle `dessinerWii()` pour la Wii. Ce sont des **bulles** translucides qui montent en se balançant (même technique que la poussière de la PS2 : un sprite dessiné une fois, recopié avec `drawImage`) et **trois vagues** pâles en bas, des sinus remplis.

### 12. Désactiver les statuts

Les statuts (pas commencé, en cours, terminé, 100 %) peuvent être cachés. Dans la liste des statuts de la barre d'outils, la dernière option est **Désactiver les statuts** : la liste disparaît, les pastilles sous les jeux (et sur le dos du boîtier) aussi, et un bouton **Activer les statuts** prend sa place. Un clic dessus et tout revient, avec la liste pour filtrer. Le choix est mémorisé (`suiviPs2.montrerStatuts` dans le `localStorage`) et vaut pour les deux consoles. Rien n'est supprimé : le statut de chaque jeu reste enregistré, et le champ est toujours dans la fiche d'un jeu. Côté code : `etat.montrerStatuts`, `basculerStatuts()` dans `app.js`, et l'attribut HTML `hidden` pour cacher la liste ou le bouton.

Le **PAL / NTSC-U / NTSC-J** écrit sous chaque jeu est le standard vidéo, donc la région de ta version : PAL = Europe (et Australie…), NTSC-U = USA / Canada, NTSC-J = Japon. `standardVideo()` le déduit de la région du fichier ; `explicationStandard()` donne l'infobulle quand on survole le mot.

### 13. La vue Étagère (`style.css` section 5, `creerTranche` et `apercuEtagere` dans `app.js`)

**Le meuble.** Il est dessiné par un seul `background` qui se répète toutes les 280 px (250 px de tranche + 30 px de planche) : à chaque rangée, une planche en trois bandes (le dessus clair, la tranche avant plus foncée, une ombre dessous), sans cadre autour. La **texture bois** est un calque `::before` posé par-dessus, fait de traits horizontaux fins (des `repeating-linear-gradient` de périodes différentes pour éviter un motif régulier) et découpé par un `mask` pour ne rester que sur la planche. Ce masque sert aussi à **arrondir les coins** de la planche (6 morceaux qui s'additionnent : le milieu, le haut et le bas en retrait de 4 px, et 4 quarts de cercle faits avec des `radial-gradient`) : un `background` ne peut pas avoir de `border-radius` tout seul quand il se répète, donc on passe par le masque. Comme c'est le fond qui se répète, chaque rangée a sa planche, même quand les jeux passent à la ligne. Les couleurs sont des **variables CSS** (`--planche-dessus`, `--veine`...) : la Wii n'a qu'à les redéfinir (planche blanche, meuble bleuté) sans recopier les règles.

**Les tranches.** Chacune a un reflet vertical (un `::after` avec un dégradé), un liseré en bas de la couleur de la jaquette (une `inset box-shadow`) et une ombre posée sur la planche.

**Le survol.** Au lieu de pencher la tranche, elle se soulève un peu, grossit légèrement et brille de sa couleur. Ses voisines s'écartent : `.tranche-seule:hover + .tranche-seule` vise la suivante, et `:has(+ .tranche-seule:hover)` vise la précédente (`:has` = « qui contient / est suivi de »). Une **bulle** montre aussi la jaquette, le titre, le standard (PAL...) et le prix : c'est UN seul élément (`apercuEtagere`) qu'on déplace avec `getBoundingClientRect()` (la position de la tranche dans la fenêtre), au-dessus de la tranche ou en dessous s'il n'y a pas la place. Elle marche aussi au clavier (Tab) et n'existe pas sur écran tactile (`@media (hover: none)`).

### 14. Exporter et importer (`echange.js`)

Tout est dans `js/echange.js`. Le bouton **Exporter ▾** ouvre un menu : tu choisis d'abord la console (**PS2**, **Wii** ou **Les deux**, la console affichée est présélectionnée), puis le format :

- **Sauvegarde (.json)** : tout, wishlist comprise. Sert à *restaurer*.
- **Tableur (.csv)** : une ligne par jeu avec les colonnes Console, Liste (Collection ou Wishlist), Titre, Région, Standard, État, Prix, Date d'achat, Notes (et Statut si les statuts sont activés). S'ouvre dans Excel ou Google Sheets.
- **Liste texte (.txt)** : une section `=== PS2 ===` par console, avec deux listes à puces triées par titre.

**Importer** relit ces trois formats (et les anciennes sauvegardes) :

- `.json` **remplace** la collection et la wishlist des consoles du fichier (une confirmation s'affiche si tu as déjà des jeux). C'est une restauration.
- `.csv` et `.txt` **ajoutent** les jeux à ceux que tu as déjà : un jeu qui existe déjà (même titre et même région) n'est pas ajouté en double. Pratique pour compléter ta collection depuis un tableur fait à la main : il suffit d'une colonne « Titre » sur la première ligne (Région, État, Prix, Notes… sont facultatives). Sans colonne Console, les jeux vont dans la console affichée. Un `.txt` peut aussi être une simple liste, un titre par ligne (avec ou sans puce).
- Ces jeux n'ont pas de nom de fichier d'image : `relierAuCatalogue()` retrouve leur jaquette en cherchant leur titre dans le catalogue (sans accents ni majuscules). Pour la console qui n'est pas affichée, ça se fait au prochain chargement de son catalogue.

Comment ça marche : `lireDonnees(id)` et `ecrireDonnees(id, ...)` lisent et écrivent une console directement dans le `localStorage`, même si ce n'est pas celle affichée. Pour télécharger, on met le texte dans un `Blob` (un fichier en mémoire) et on clique sur un lien `<a download>` invisible. Pour le CSV : séparateur `;` (l'Excel français), un caractère spécial au début (le BOM) pour que les accents passent, et les cellules qui contiennent `;`, `"` ou un retour à la ligne sont mises entre guillemets. À l'import, `lireLignesCsv()` relit tout ça caractère par caractère. Le menu lui-même est un `<div>` en `position: absolute` qu'on cache avec l'attribut `hidden`.

### 15. Les recommandations (`recommandations.js`)

Le bouton **✦ Recommandations** (à gauche de Wishlist) ouvre une bibliothèque de jeux à découvrir, d'après ce que tu possèdes. Tu peux choisir de te baser sur **tes jeux + ta wishlist** (les jeux voulus comptent pour moitié) ou sur **tes jeux seulement**. Chaque jeu proposé a une raison écrite dessous (« Même série que… », « Dans l'esprit de… ») et deux boutons : **+ Wishlist** et **Je l'ai** (l'ajoute à ta collection). On ne te propose jamais un jeu que tu as déjà ou que tu cherches déjà. Avec une collection vide, tu vois les classiques de la console.

Il n'y a **pas d'intelligence artificielle ni de serveur** : le calcul se fait dans ton navigateur, avec trois indices que le site connaît déjà.

1. **La même série** (indice le plus fort). `tokensSerie()` garde les premiers mots d'un titre jusqu'au premier numéro (« Gran Turismo 4 » devient `["gran", "turismo"]`) et `memeSerie()` compare : au moins 2 mots utiles identiques, ou un seul mot de série qui est le début de l'autre titre (« Burnout 3 » et « Burnout Revenge »). Un seul mot commun ne suffit pas (« Silent Hill » et « Silent Scope » n'ont rien à voir).
2. **Les mots-clés** de `mots-cles.js` (course, combat, horreur…). Un mot rare compte plus qu'un mot courant : c'est l'**IDF**, `ln(nombre de jeux / nombre de jeux qui ont ce mot)`. Les mots présents dans plus de 30 % des jeux sont ignorés.
3. **La popularité** : les jeux du top 100 reçoivent un bonus (`populaires.js`).

La note finale est `4 × série + mots-clés + popularité`. Pour que ce ne soit pas que des suites, la liste contient **au plus 60 % de suites** et au plus 3 jeux par série : le reste, ce sont des jeux « dans l'esprit » de ta collection. Les recommandations dépendent de la qualité des règles de `mots-cles.js` : ajoute des règles là-bas pour les améliorer.

### 16. Le compte et la base de données (`compte.js`, `supabase/schema.sql`)

Le bouton **Se connecter avec Google** (en haut à droite) passe par **Supabase**, un service qui fournit une base de données PostgreSQL et la gestion des comptes. Le site ne parle jamais directement à Google : il envoie vers Supabase, qui envoie vers Google, qui renvoie vers Supabase, qui te renvoie sur le site, connecté. C'est pour ça que le *Client secret* Google est rangé dans le tableau de bord Supabase, et jamais dans le code.

Dans `compte.js`, l'URL du projet et la clé *publishable* sont écrites en clair : elles sont **faites pour être publiques**. La vraie protection est dans la base (`supabase/schema.sql`), avec deux verrous :
- les **`grant`** décident qui peut entrer dans une table : seulement les utilisateurs connectés (`authenticated`), et rien pour les visiteurs anonymes (`anon`) ;
- la **RLS** (*Row Level Security*) décide quelles lignes chacun voit : Supabase ajoute « `WHERE user_id = moi` » à chaque requête.

Côté code : la bibliothèque Supabase est chargée depuis un CDN (une balise `<script>`, sans installation) et crée la variable `supabase`. `Compte.init()` fabrique le client, puis `onAuthStateChange` est appelé au démarrage et à chaque connexion ou déconnexion : c'est le seul endroit qui met à jour le bouton (`afficherCompte()`). Le nom de la personne est mis avec `textContent`, jamais `innerHTML`, pour la même raison que `esc()` (la faille XSS).

⚠ Le login demande une adresse `http://` : lance le site avec **Live Server** (`http://127.0.0.1:5500`), pas en double-cliquant.

### 17. La synchronisation, sans jamais perdre un jeu (`synchro.js`)

Le principe s'appelle **« local d'abord »** : le `localStorage` reste la copie de travail. La page lit et écrit toujours dedans, donc tout reste instantané et marche même sans être connecté ou sans internet. En plus, quand tu es connecté, chaque changement part vers la base, en arrière-plan. Le petit indicateur à côté de ton nom indique où on en est : **☁ À jour**, **⟳ Envoi…** ou **⚠ En attente** (pas de réseau : rien n'est perdu, ça repartira tout seul).

Quatre idées garantissent qu'aucun jeu ne se perd :
1. **La file d'attente.** Chaque changement est noté dans une liste « à envoyer », elle-même rangée dans le `localStorage` (`suiviPs2.synchro.attente`). Un jeu ne quitte la file que quand la base a confirmé l'avoir reçu. Onglet fermé, pas de réseau, pas connecté : la file attend.
2. **La date de modification** (`modifieLe` / `modifie_le`). Si le même jeu a été modifié sur deux appareils, la modification la plus récente gagne, jeu par jeu.
3. **Les suppressions sont marquées** (`supprime_le`) au lieu d'effacer la ligne. Un autre appareil qui avait encore le jeu apprend qu'il a été supprimé, au lieu de le renvoyer.
4. **La fusion à la connexion.** On prend les jeux de la base **et** ceux de cet appareil. Un jeu qui n'existe que sur cet appareil (ajouté avant d'avoir un compte, ou hors connexion) est envoyé, jamais jeté. Si quelqu'un d'autre se connecte sur ton navigateur, tes jeux sont mis de côté (`suiviPs2.synchro.sauvegarde`) et reviennent à ta prochaine connexion.

**Comment on voit ce qui a changé ?** `Collection.sauver()` et `Wishlist.sauver()` appellent `enregistrerListe()`. Cette fonction compare la nouvelle liste à l'ancienne (encore dans le `localStorage`), jeu par jeu, grâce à une **empreinte** : le jeu transformé en texte, champs triés par ordre alphabétique. Une empreinte différente veut dire que le jeu a été modifié, et un id absent qu'il a été supprimé. Le reste du site n'a rien à savoir : qu'un jeu soit ajouté depuis la fiche, la wishlist, les recommandations ou un import, tout passe par là.

**La traduction JS ↔ SQL** : `versLigne()` transforme un jeu en ligne de table (`dateAchat` → `date_achat`, `""` → `null`, millisecondes → date ISO, et une valeur inconnue devient `null` pour respecter les `check` de la base). `depuisLigne()` fait l'inverse.

Pour envoyer, on utilise un **upsert** (« insert, ou update si la ligne existe déjà »), par paquets de 200. Les envois attendent 1,5 s après le dernier changement : si tu tapes une note, on n'envoie pas une requête par lettre.

### 18. Les infos IGDB (`igdb.js`, `supabase/functions/igdb/index.ts`)

**IGDB** (igdb.com, qui appartient à Twitch) est une grande base de données de jeux. La fiche d'un jeu affiche ce qu'elle sait : genres, année, éditeur, développeur, note sur 100, résumé (en anglais), et un lien vers sa page. Il faut être connecté.

**Pourquoi une fonction serveur ?** IGDB demande un *secret* (celui de l'application Twitch), qui ne peut pas être dans le site public, et IGDB refuse les appels venus d'un navigateur. La **Edge Function** `igdb` tourne chez Supabase : le secret est rangé dans ses *Secrets* (`IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`), jamais dans le code. Elle vérifie d'abord que la personne est connectée, sinon n'importe qui pourrait épuiser le quota (4 requêtes par seconde). Elle cherche ensuite chaque titre sur la bonne console (PS2 = 8, Wii = 5 chez IGDB) et garde le résultat dont le nom ressemble le plus au titre. Pour la modifier : édite le fichier, puis colle-le dans *Supabase → Edge Functions → igdb → Code* et clique sur **Deploy**. Pour la tester, envoie `debug: true` : elle renvoie aussi ce qu'IGDB a trouvé.

**Le cache.** Chaque réponse est gardée dans le `localStorage` (`suiviPs2.igdb`, `suiviPs2.wii.igdb`) : 90 jours pour un jeu trouvé, 7 jours pour un jeu introuvable. Une fiche déjà vue s'affiche donc instantanément.

**Les recommandations** utilisent deux nouvelles infos : les **« jeux similaires »** qu'IGDB donne pour chacun de tes jeux (un jeu cité monte beaucoup, avec la raison « Conseillé par IGDB si tu aimes… »), et les **genres**, quand on les connaît. La première ouverture de la fenêtre demande à IGDB les jeux de ta collection (c'est affiché : « Analyse de ta collection… 10 / 40 »), les suivantes utilisent le cache.

Les conditions d'IGDB demandent de citer la source : « Données : IGDB.com » est affiché partout où on montre leurs infos.

**Les titres traduits.** IGDB connaît surtout les noms anglais, et « La Revanche des Sith » ne trouve rien. Le site essaie donc deux choses :
- la fonction cherche la fin du titre dans les **noms traduits** d'IGDB (`alternative_names`, `game_localizations`) ;
- le site cherche dans le **catalogue** la version anglaise du même jeu (`Catalogue.titreAnglais()`) : les traductions commencent pareil (« Star Wars - Episode III - … »). Cette recherche est prudente, parce que deux jeux qui commencent pareil peuvent être différents : elle ne l'utilise que pour un jeu sorti dans un seul pays non anglophone, quand il n'existe qu'une seule version anglaise, et que celle-ci n'existe pas dans cette langue.

Si un jeu reste introuvable, le bouton **Réessayer** de la fiche oublie le résultat gardé en cache et redemande.

### 19. Changer la jaquette

Les images viennent du dépôt communautaire libretro-thumbnails, qui contient parfois des erreurs. Par exemple, la jaquette « Star Wars - Episode III - La Revanche des Sith (France) » est en réalité l'allemande. Le bouton **🖼 Changer la jaquette** de la fiche propose toutes les jaquettes du même jeu : ses autres régions et ses traductions (`Catalogue.traductions()`). Choisir une image change le champ `fichier` du jeu. La tranche, la capture du dos et la synchronisation suivent, mais le titre et la région de ton exemplaire ne changent pas.

### 20. La sécurité (relecture du 28 novembre 2026)

Le site a été relu en entier, en suivant les failles les plus courantes sur Internet (la liste **OWASP Top 10**). Voici les protections, et où elles sont.

**1. Le XSS (injection de code dans la page).** Tout texte qui vient de toi, d'un fichier importé ou d'internet passe par `esc()` avant d'aller dans du HTML (ou par `textContent`). Testé avec des titres, des notes et des fichiers piégés (`<img onerror=…>`, `<svg onload=…>`) : rien ne s'exécute. Attention, `esc()` ne suffit pas pour une **adresse** : un lien `javascript:…` resterait cliquable. Les adresses venues de l'extérieur sont donc vérifiées avant d'aller dans un `href` ou un `src` : le lien IGDB doit commencer par `https://www.igdb.com/`, et la photo du compte par `https://`.

**2. La CSP (*Content Security Policy*)**, dans le `<head>` d'`index.html`. Elle dit au navigateur d'où la page a le droit de charger du code, des images et des polices. Tout le reste est bloqué. C'est une deuxième barrière : même si un `<script>` arrivait dans la page, il ne serait pas exécuté. Le petit script de Live Server est autorisé grâce à son empreinte (`sha256-…`). **Si tu ajoutes un service** (une API, des images d'un autre site), ajoute-le à la CSP. Sinon il sera bloqué, et la console F12 te dira ce qui a été bloqué.

**3. L'empreinte SRI** de la bibliothèque Supabase (`integrity="sha384-…"`). La version est fixée (2.119.2). Si le CDN servait un autre fichier, le navigateur refuserait de l'exécuter. Pour changer de version, il faut recalculer l'empreinte :
```
curl -sL https://cdn.jsdelivr.net/npm/@supabase/supabase-js@VERSION/dist/umd/supabase.js | openssl dgst -sha384 -binary | openssl base64 -A
```

**4. Les données importées.** On ne fait jamais confiance à un fichier. `nettoyerJeu()` (dans `collection.js`) ne garde que des valeurs du bon type et dans les limites (`LIMITES`) : titre de 300 caractères maximum, notes de 2 000, prix entre 0 et 999 999,99, date qui existe vraiment. Deux jeux ne peuvent plus avoir le même `id` (avant, supprimer l'un supprimait l'autre). Le piège `ETATS["__proto__"]` est évité avec `Object.hasOwn`.

**5. L'injection de formule CSV.** Excel exécute une cellule qui commence par `=`, `+`, `-` ou `@`. L'export met une apostrophe devant (`'=…`), et l'import l'enlève.

**6. La base (Supabase).** Les `grant` et la RLS empêchent un visiteur anonyme de lire, d'ajouter ou de supprimer quoi que ce soit (testé). En plus, `schema.sql` fixe des **limites** : longueur des textes, et 5 000 jeux au plus par personne. Une fois le site public, personne ne pourra remplir la base. La synchronisation n'envoie que des lignes valides. Si la base en refuse une quand même, les autres passent : la synchro ne reste jamais bloquée.

**7. La fonction IGDB.** Le secret Twitch reste chez Supabase. La fonction refuse les personnes non connectées, n'accepte que les appels venant de ton site (CORS, liste `ORIGINES`), et limite chaque personne à 30 appels par minute.

**8. Les secrets.** Aucun secret dans le code ni dans l'historique Git (vérifié). L'URL Supabase et la clé *publishable* sont faites pour être publiques.

**Deuxième relecture (28 novembre 2026, plus tard).**
- **La CSP n'autorise plus tout jsDelivr**, seulement *le* fichier de Supabase (son adresse complète). Avant, un pirate qui aurait réussi à glisser une balise `<script>` aurait pu charger n'importe quel paquet publié sur ce CDN, y compris le sien. **Pour changer de version de Supabase**, il faut donc modifier l'adresse à **deux** endroits : la CSP et la balise `<script>` (et recalculer l'empreinte).
- **Le stockage plein.** Le navigateur ne garde qu'environ 5 Mo par site. Avant, si l'écriture échouait, la file d'attente notait quand même le changement. Pour une suppression ratée, la base en ligne aurait alors effacé un jeu qui était toujours là. Maintenant, `enregistrerListe()` écrit d'abord la liste, et ne remplit la file qu'**après** une écriture réussie. S'il manque de la place, les caches IGDB (qui se re-remplissent tout seuls) sont vidés. Si ça ne suffit pas, un message le dit et la page revient à ce qui est vraiment enregistré. Le cache IGDB jette aussi ses entrées périmées, pour ne pas grossir sans fin.
- **IGDB : des infos décalées.** Un titre qui devenait vide une fois nettoyé (un jeu appelé « Platinum »…) était ignoré par la fonction. Les réponses suivantes étaient alors attribuées au mauvais jeu. Le site n'envoie plus de titre vide, et refuse une réponse qui n'a pas autant de résultats que de titres demandés.
- **La synchronisation** ne mélange plus à ta collection les jeux lus pour un compte dont on s'est déconnecté pendant la lecture. La déconnexion attend aussi la fin d'un envoi déjà en route.
- **Petits bugs** : un titre fait seulement d'espaces n'est plus accepté à l'ajout manuel. La date d'achat au dos du boîtier n'affiche plus la veille sur les ordinateurs à l'heure d'Amérique. Un cache du catalogue abîmé ne bloque plus le chargement (même « Réessayer » relisait le même cache). Une sauvegarde `.json` sans wishlist ne vide plus la tienne. Un fichier de plus de 5 Mo est refusé. Une console au nom piégé (`constructor`) est refusée (`estUneConsole()` dans `consoles.js`).

**Ce qui reste à savoir :**
- quand on se déconnecte, la collection **reste dans le navigateur** (c'est voulu, pour ne jamais perdre de jeux). Sur un ordinateur partagé, quelqu'un pourrait la voir avec F12 ;
- GitHub Pages ne permet pas d'interdire l'affichage du site dans une autre page (*clickjacking*). Le risque est faible ici : aucune action dangereuse ne se fait en un clic ;
- à la publication (étape 5), il faudra ajouter l'adresse du site dans la CSP, dans `ORIGINES` (fonction IGDB) et dans Supabase / Google.

## Idées pour continuer (pour t'entraîner)

- **Facile** : ajouter un champ « Langue » ou « Note /10 » au formulaire (`remplirChamps` et `lireChamps`, puis l'afficher dans `htmlDos`).
- **Moyen** : une statistique « jeux par statut » sous forme de petite barre de progression.
- **Moyen** : prendre en photo le dos de tes boîtiers et l'afficher sur le verso (un `<input type="file">` et `FileReader`).
- **Moyen** : ajouter une troisième console (GameCube, PS1…) en suivant le « pour ajouter une console » de la section 10.
- **Plus dur** : remplacer le `localStorage` par une vraie base de données avec un petit serveur PHP + MySQL, pour retrouver ta collection sur tous tes appareils.

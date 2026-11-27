/* =====================================================================
   fond.js — le décor animé (orbes pour la PS2, bulles et vagues pour la Wii)
   ---------------------------------------------------------------------
   Le décor change avec la console (attribut data-console sur <html>, voir
   app.js). Ce qui suit décrit celui de la PS2 ; celui de la Wii est expliqué
   plus bas (fonction dessinerWii).

   Inspiré de l'écran de démarrage de la PS2 : de petites sphères bleues
   qui se croisent en dessinant des vagues.

   Les idées :
   - Un "trio" = 3 orbes qui avancent ensemble sur l'écran. Chacune suit une
     courbe en sinus (une vague), mais décalée d'un tiers de tour (2π/3) par
     rapport aux autres : les trois courbes se croisent sans arrêt, comme
     les brins d'une tresse.
   - Le cosinus de la phase sert de "profondeur" : quand une orbe est "devant"
     elle est plus grande et plus lumineuse, "derrière" elle est plus petite
     et plus pâle. Ça donne une impression de 3D avec du simple 2D.
   - Chaque orbe laisse une traîne fine. La position est une FORMULE du temps
     (position(trio, i, t)), donc pour dessiner la traîne il suffit de
     calculer la même formule à des instants un peu plus anciens et de
     relier les points par un trait qui s'affine.
   - Pour la lueur, on dessine d'abord l'orbe UNE fois dans un petit canvas
     (le "sprite"), puis on le recopie partout avec drawImage() : beaucoup
     plus rapide que de recalculer un dégradé à chaque image.
   - globalCompositeOperation = "lighter" additionne les couleurs : là où
     deux orbes se superposent, ça brille plus fort.
   ===================================================================== */

function demarrerFond(canvas) {
  const ctx = canvas.getContext("2d");
  // Si la personne a demandé "moins d'animations" dans son système : image fixe
  const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let L = 0, H = 0;   // largeur et hauteur de la fenêtre, en pixels CSS

  /* Les trios. y = hauteur de la vague (0 = haut de l'écran, 1 = bas),
     amp = hauteur des vagues en pixels, lambda = longueur d'une vague,
     vitesse = pixels par seconde, dir = sens (1 vers la droite, -1 vers la
     gauche), taille = rayon du cœur de l'orbe. */
  // couleurs = une par orbe du trio (comme dans le menu de la PS2 : bleu, blanc, mais aussi vert, rouge, violet)
  const BLEU = [120, 175, 255], BLANC = [225, 240, 255], VERT = [90, 255, 130],
        ROUGE = [255, 90, 80], VIOLET = [170, 120, 255], CYAN = [110, 225, 255];
  const TRIOS = [
    { y: 0.84, amp: 46, lambda: 520, vitesse: 34, dir: 1,  phase: 0, x0: 120, taille: 3.2, couleurs: [BLANC, VERT, VIOLET] },
    { y: 0.93, amp: 30, lambda: 380, vitesse: 50, dir: -1, phase: 2, x0: 700, taille: 2.8, couleurs: [CYAN, BLANC, ROUGE] },
    { y: 0.74, amp: 58, lambda: 700, vitesse: 26, dir: 1,  phase: 4, x0: 900, taille: 2.6, couleurs: [BLEU, VIOLET, BLANC] }
  ];
  const BRINS = 3;      // orbes par trio
  const TRAINEE = 26;   // nombre de petits segments qui forment la traîne
  const PAS = 0.06;     // secondes entre deux points de la traîne
  const EPAISSEUR = 1.3; // épaisseur de la traîne à la base, en pixels (elle s'affine jusqu'à 0)

  /* Le sprite : une orbe dessinée une seule fois (cœur blanc, halo coloré
     qui s'estompe jusqu'à être transparent sur les bords) */
  function fabriquerSprite([r, g, b]) {
    const s = document.createElement("canvas");
    s.width = s.height = 128;
    const c = s.getContext("2d");
    const degrade = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    degrade.addColorStop(0, "rgba(255, 255, 255, 1)");
    degrade.addColorStop(0.18, "rgba(255, 255, 255, 0.9)");
    degrade.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, 0.65)`);
    degrade.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, 0.15)`);
    degrade.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    c.fillStyle = degrade;
    c.fillRect(0, 0, 128, 128);
    return s;
  }
  for (const trio of TRIOS) trio.sprites = trio.couleurs.map(fabriquerSprite);  // un sprite par orbe

  // De petites poussières floues qui montent lentement, comme dans le menu de la PS2.
  // Leur place doit paraître aléatoire. Un premier essai calculait x et y à partir
  // du même numéro i : x et y évoluaient ensemble, donc tout s'alignait en diagonale !
  // Ici, chaque valeur est tirée séparément avec un petit générateur pseudo-aléatoire
  // (mulberry32). Avec une "graine" fixe, on obtient des nombres qui semblent
  // aléatoires mais qui sont les mêmes à chaque chargement de la page.
  function generateur(graine) {
    return function () {
      graine |= 0; graine = (graine + 0x6D2B79F5) | 0;
      let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;      // un nombre entre 0 et 1
    };
  }
  const alea = generateur(20051);
  const poussieres = Array.from({ length: 40 }, () => ({
    x: alea(),                              // position horizontale (0 à 1)
    y: alea(),                              // position verticale (0 à 1)
    vitesse: 0.002 + alea() * 0.007,        // fraction de la hauteur par seconde
    derive: alea() * 6.28,                  // décalage de leur petit balancement
    taille: 1 + alea() * 2.5,
    alpha: 0.06 + alea() * 0.2
  }));
  const spritePoussiere = fabriquerSprite([190, 220, 255]);

  /* ---------- Décor de la Wii : bulles qui montent + vagues douces ----------
     Le menu de la Wii est clair et calme. Ici : de grosses bulles translucides qui
     montent lentement en se balançant, et trois vagues pâles en bas de l'écran.
     Même technique que pour la PS2 : une bulle est dessinée une seule fois dans un
     petit canvas (le sprite), puis recopiée avec drawImage(). Leur place vient du
     même générateur pseudo-aléatoire, donc elle ne forme aucune ligne. */
  function fabriquerBulle([r, g, b]) {
    const s = document.createElement("canvas");
    s.width = s.height = 128;
    const c = s.getContext("2d");
    // le corps : presque transparent au centre, un liseré coloré près du bord
    const corps = c.createRadialGradient(64, 64, 0, 64, 64, 62);
    corps.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.05)`);
    corps.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.12)`);
    corps.addColorStop(0.93, `rgba(${r}, ${g}, ${b}, 0.6)`);
    corps.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    c.fillStyle = corps;
    c.fillRect(0, 0, 128, 128);
    // le petit reflet blanc en haut à gauche
    const reflet = c.createRadialGradient(44, 42, 0, 44, 42, 16);
    reflet.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    reflet.addColorStop(1, "rgba(255, 255, 255, 0)");
    c.fillStyle = reflet;
    c.fillRect(0, 0, 128, 128);
    return s;
  }
  const COULEURS_BULLES = [[90, 175, 240], [90, 175, 240], [90, 175, 240], [120, 210, 190], [170, 150, 240]];
  const spritesBulles = COULEURS_BULLES.map(fabriquerBulle);
  const aleaWii = generateur(20061109);   // la Wii est sortie fin 2006
  const bulles = Array.from({ length: 30 }, () => ({
    x: aleaWii(), y: aleaWii(),
    vitesse: 0.008 + aleaWii() * 0.02,       // fraction de la hauteur par seconde
    derive: aleaWii() * 6.28,
    taille: 14 + aleaWii() * aleaWii() * 90,   // beaucoup de petites, quelques grosses
    alpha: 0.35 + aleaWii() * 0.5,
    sprite: Math.floor(aleaWii() * spritesBulles.length)
  }));
  // y = hauteur moyenne de la vague (0 haut, 1 bas), amp = hauteur, lambda = longueur d'onde
  const VAGUES = [
    { y: 0.90, amp: 26, lambda: 900, vitesse: 0.35, phase: 0, couleur: "rgba(255, 255, 255, 0.6)" },
    { y: 0.94, amp: 20, lambda: 650, vitesse: -0.5, phase: 2, couleur: "rgba(130, 200, 245, 0.28)" },
    { y: 0.97, amp: 14, lambda: 480, vitesse: 0.7, phase: 4, couleur: "rgba(70, 165, 235, 0.2)" }
  ];

  function dessinerWii(t) {
    ctx.globalCompositeOperation = "source-over";   // couleurs normales (la PS2 utilise "lighter")
    ctx.clearRect(0, 0, L, H);
    for (const v of VAGUES) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= L + 16; x += 16) {
        const y = H * v.y + v.amp * Math.sin(2 * Math.PI * x / v.lambda + t * v.vitesse + v.phase)
                          + v.amp * 0.4 * Math.sin(2 * Math.PI * x / (v.lambda * 0.43) - t * v.vitesse * 0.6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(L + 16, H);
      ctx.closePath();
      ctx.fillStyle = v.couleur;
      ctx.fill();
    }
    for (const b of bulles) {
      const y = ((b.y - b.vitesse * t) % 1 + 1) % 1;                    // monte, puis réapparaît en bas
      const x = b.x + Math.sin(t * 0.3 + b.derive) * 0.015;             // se balance doucement
      ctx.globalAlpha = b.alpha;
      ctx.drawImage(spritesBulles[b.sprite], x * L - b.taille / 2, y * (H + b.taille) - b.taille / 2, b.taille, b.taille);
    }
    ctx.globalAlpha = 1;
  }

  function redimensionner() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);  // net sur écran HD, sans trop de calcul
    L = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(L * ratio);
    canvas.height = Math.round(H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);               // on dessine en pixels CSS
    if (reduit) dessiner(9000);                                // image fixe : on redessine après un redimensionnement
  }

  /* LA formule : où est l'orbe numéro i du trio, à l'instant t (en secondes) ?
     x avance à vitesse constante et recommence de l'autre côté quand elle
     sort de l'écran (le modulo %). y suit un sinus dont la phase dépend de x
     (la forme de la vague), de t (la vague avance) et de i (le décalage de 2π/3
     entre les trois orbes : c'est ce qui les fait se croiser). */
  function position(trio, i, t) {
    const marge = 80, total = L + marge * 2;
    let x = (trio.x0 + trio.dir * trio.vitesse * t + i * 14) % total;
    if (x < 0) x += total;
    x -= marge;
    const phase = 2 * Math.PI * x / trio.lambda + trio.phase + t * 0.5 + i * 2 * Math.PI / BRINS;
    const amp = trio.amp * (0.8 + 0.2 * Math.sin(t * 0.3 + trio.phase));  // les vagues respirent doucement
    return { x, y: H * trio.y + amp * Math.sin(phase), z: Math.cos(phase) };
  }

  function dessiner(ms) {
    const t = ms / 1000;
    if (document.documentElement.dataset.console === "wii") { dessinerWii(t); return; }
    ctx.clearRect(0, 0, L, H);
    ctx.globalCompositeOperation = "lighter";   // les couleurs s'additionnent : ça brille plus fort quand deux orbes se superposent

    ctx.lineCap = "round";
    for (const trio of TRIOS) {
      for (let i = 0; i < BRINS; i++) {
        const tete = position(trio, i, t);
        const [r, g, b] = trio.couleurs[i];
        const profondeur = (tete.z + 1) / 2;                 // 0 = derrière, 1 = devant

        // La traîne : un trait FIN, dessiné en petits segments dont l'épaisseur
        // et l'opacité diminuent jusqu'à zéro (comme une comète).
        let prec = tete;
        for (let k = 1; k <= TRAINEE; k++) {
          const p = position(trio, i, t - k * PAS);
          if ((p.x - tete.x) * trio.dir > 0) break;           // la traîne a "traversé" le bord de l'écran : on arrête
          const reste = 1 - k / (TRAINEE + 1);                // 1 près de la tête, 0 au bout
          ctx.globalAlpha = (0.25 + 0.5 * profondeur) * reste * reste;
          ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.lineWidth = EPAISSEUR * reste;
          ctx.beginPath();
          ctx.moveTo(prec.x, prec.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          prec = p;
        }

        // La tête : un petit point lumineux, un peu plus grand quand l'orbe est "devant"
        ctx.globalAlpha = 0.5 + 0.5 * profondeur;
        const d = trio.taille * (0.75 + 0.5 * profondeur) * 6;
        ctx.drawImage(trio.sprites[i], tete.x - d / 2, tete.y - d / 2, d, d);
      }
    }

    for (const p of poussieres) {
      const y = ((p.y - p.vitesse * t) % 1 + 1) % 1;               // monte, puis réapparaît en bas
      const x = p.x + Math.sin(t * 0.25 + p.derive) * 0.012;   // petit balancement, différent pour chaque poussière
      ctx.globalAlpha = p.alpha;
      const d = p.taille * 8;
      ctx.drawImage(spritePoussiere, x * L - d / 2, y * H - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }

  redimensionner();
  window.addEventListener("resize", redimensionner);
  // En mode "moins d'animations", l'image est fixe : on la redessine quand on change de console
  document.addEventListener("changement-console", () => { if (reduit) dessiner(9000); });
  if (!reduit) {
    // requestAnimationFrame rappelle la fonction avant chaque image affichée
    // (60 fois par seconde environ) et se met en pause quand l'onglet est caché.
    const boucle = ms => { dessiner(ms); requestAnimationFrame(boucle); };
    requestAnimationFrame(boucle);
  }
}

const canvasFond = document.getElementById("orbes");
if (canvasFond) demarrerFond(canvasFond);

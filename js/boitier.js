/* =====================================================================
   boitier.js — fabrique le boîtier (PS2 ou Wii) en 3D
   ---------------------------------------------------------------------
   Il n'y a pas de vraie 3D ici (pas de WebGL) : c'est du CSS 3D.
   Un boîtier = une boîte à 6 faces (des <div>) que le CSS place dans
   l'espace avec transform: rotateY(...) translateZ(...).
   Le JavaScript se contente de :
     1. créer ces 6 <div> avec le bon contenu,
     2. changer deux variables CSS, --rx et --ry (les angles de
        rotation), quand on bouge la souris ou qu'on fait glisser.
   Toute la géométrie est dans css/style.css (section "BOÎTIER 3D").
   ===================================================================== */

/* Protège le texte avant de l'insérer dans du HTML.
   Sans ça, un titre contenant "<script>" serait exécuté comme du code ! */
function esc(texte) {
  return String(texte ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/* Une couleur stable par titre (le même titre donne toujours la même teinte) */
function teinte(titre) {
  let h = 0;
  for (const c of titre) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

/* ---------- Couleur de la tranche ----------
   La tranche prend la teinte dominante de la jaquette. Pour la trouver, on
   dessine l'image en TOUT PETIT (24 × 34 pixels) dans un <canvas> invisible,
   puis on lit les pixels avec getImageData() et on fait une moyenne. Les
   pixels gris, noirs ou blancs comptent peu : seuls les pixels bien colorés
   "votent".

   Le navigateur n'autorise la lecture des pixels d'une image venant d'un
   autre site que si ce site l'autorise (CORS : crossOrigin = "anonymous").
   Si ça échoue, on garde la teinte déduite du titre : la tranche reste jolie,
   juste moins fidèle.

   Une fois calculée, la couleur est gardée dans le localStorage pour ne pas
   refaire le calcul à chaque affichage (et pour la vue Étagère). */
let cacheCouleurs = {};
try { cacheCouleurs = JSON.parse(localStorage.getItem("suiviPs2.couleurs")) || {}; } catch (e) { /* tant pis */ }
const calculsEnCours = new Map(); // évite de calculer 2 fois la même jaquette en même temps

// Un même nom de fichier peut exister sur PS2 ET sur Wii (ex. un jeu multiplateforme) :
// pour ne pas mélanger leurs couleurs, la clé du cache contient la console (sauf PS2,
// pour garder les couleurs déjà calculées).
const cleCouleur = fichier => (Machine.id === "ps2" ? "" : Machine.id + "/") + fichier;

function couleurEnCache(fichier) {
  return fichier ? cacheCouleurs[cleCouleur(fichier)] || null : null;
}

function couleurJaquette(fichier) {
  const cle = cleCouleur(fichier);
  if (cacheCouleurs[cle]) return Promise.resolve(cacheCouleurs[cle]);
  if (calculsEnCours.has(cle)) return calculsEnCours.get(cle);

  const calcul = new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";            // demande l'autorisation de lire les pixels
    img.onload = () => {
      try {
        const L = 24, H = 34;
        const canvas = document.createElement("canvas");
        canvas.width = L; canvas.height = H;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, L, H);
        const couleur = moyenneColoree(ctx.getImageData(0, 0, L, H).data);
        if (couleur) {
          cacheCouleurs[cle] = couleur;
          try { localStorage.setItem("suiviPs2.couleurs", JSON.stringify(cacheCouleurs)); } catch (e) { /* plein */ }
        }
        resolve(couleur);
      } catch (e) {
        resolve(null);                        // image "contaminée" : lecture interdite
      }
    };
    img.onerror = () => resolve(null);
    img.src = Catalogue.urlJaquette(fichier);
  });
  calculsEnCours.set(cle, calcul);
  // Quand c'est fini (réussi ou non) on l'oublie : une tentative ratée,
  // par exemple hors ligne, pourra ainsi être refaite plus tard.
  calcul.then(() => calculsEnCours.delete(cle));
  return calcul;
}

/* Moyenne des couleurs d'une liste de pixels [r,g,b,a, r,g,b,a, …].
   Une teinte est un ANGLE (0° rouge, 120° vert, 240° bleu) : on ne peut pas
   faire la moyenne de 350° et 10° (ça donnerait 180° !). On additionne donc
   des vecteurs (cos, sin) et on prend l'angle du total. */
function moyenneColoree(pixels) {
  let x = 0, y = 0, poids = 0, sat = 0, n = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue;                       // pixel transparent
    const [h, s, l] = rgbVersHsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    const p = s * (1 - Math.abs(2 * l - 1));                 // 0 pour gris, noir et blanc
    x += Math.cos(h * Math.PI / 180) * p;
    y += Math.sin(h * Math.PI / 180) * p;
    sat += s * p; poids += p; n++;
  }
  if (!n) return null;
  if (poids < n * 0.03) return { h: 0, s: 0 };               // jaquette presque en noir et blanc
  return {
    h: Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360),
    s: Math.round(Math.min(85, Math.max(35, sat / poids * 100)))   // ni délavé, ni fluo
  };
}

function rgbVersHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

// Écrit la couleur dans 2 variables CSS que la tranche lit (--sh et --ss)
function appliquerCouleur(element, couleur) {
  element.style.setProperty("--sh", couleur.h);
  element.style.setProperty("--ss", couleur.s + "%");
}

/* Crée un boîtier. Renvoie l'élément HTML à placer dans la page.
   detail = true pour la grande fiche : seulement là on charge l'image du
   dos (sinon chaque carte de la liste téléchargerait 2 images au lieu d'1). */
function creerBoitier(jeu, detail = false) {
  const boitier = document.createElement("div");
  boitier.className = "boitier";
  boitier.style.setProperty("--teinte", teinte(jeu.titre));
  if (jeu.fichier) {
    // Les variables CSS posées sur le boîtier sont héritées par ses faces
    couleurJaquette(jeu.fichier).then(c => { if (c) appliquerCouleur(boitier, c); });
  }

  boitier.innerHTML = `
    <div class="boitier__corps">
      <div class="face face--avant">${htmlJaquette(jeu)}<span class="reflet"></span></div>
      <div class="face face--arriere">${htmlDos(jeu, detail)}</div>
      <div class="face face--tranche">
        <span class="tranche__console">${esc(Machine.cfg.sigle)}</span>
        <span class="tranche__titre">${esc(jeu.titre)}</span>
      </div>
      <div class="face face--charniere"></div>
      <div class="face face--haut"></div>
      <div class="face face--bas"></div>
    </div>`;

  // Si l'image ne charge pas (pas d'internet, fichier absent…),
  // on la remplace par une jaquette générée.
  const img = boitier.querySelector(".face--avant img");
  if (img) {
    img.addEventListener("error", () => {
      img.outerHTML = htmlJaquetteGeneree(jeu.titre);
    });
  }
  if (detail) gererFondDos(boitier.querySelector(".face--arriere"), jeu);
  return boitier;
}

/* Le recto : la vraie jaquette si on l'a, sinon une jaquette inventée */
function htmlJaquette(jeu) {
  if (jeu.fichier) {
    return `<img src="${esc(Catalogue.urlJaquette(jeu.fichier))}" alt="Jaquette de ${esc(jeu.titre)}" loading="lazy" draggable="false">`;
  }
  return htmlJaquetteGeneree(jeu.titre);
}

function htmlJaquetteGeneree(titre) {
  return `
    <div class="jaquette-generee">
      <div class="bandeau-console">${esc(Machine.cfg.sigle)}</div>
      <div class="jaquette-generee__titre">${esc(titre)}</div>
    </div>`;
}

/* Libellés courts de l'état, pour les pastilles du dos */
const ETATS_COURTS = { "complet": "Complet", "sans-notice": "Sans notice", "loose": "Disque seul" };

/* Le verso : une fiche stylisée avec les infos de TON exemplaire.
   Le fond est une capture d'écran du jeu (voir gererFondDos). */
function htmlDos(jeu, avecFond = false) {
  const prix = jeu.prix != null && jeu.prix !== "" ? Number(jeu.prix).toFixed(2).replace(".", ",") + " €" : "—";
  // "2025-08-14" seul serait lu comme minuit à Londres (UTC) : affiché la veille au Québec ou
  // aux Antilles. Avec "T00:00", c'est minuit à l'heure de ton ordinateur.
  const jour = dateValide(jeu.dateAchat) ? new Date(jeu.dateAchat + "T00:00") : null;
  const date = jour ? jour.toLocaleDateString("fr-FR") : "—";
  const standard = standardVideo(jeu.region);
  const fond = avecFond && jeu.fichier
    ? `<img class="dos__fond" src="${esc(Catalogue.urlCapture(jeu.fichier))}" alt="" draggable="false">`
    : "";
  return `
    <div class="dos">
      ${fond}
      <div class="dos__voile"></div>
      <div class="dos__contenu">
        <div class="bandeau-console">${esc(Machine.cfg.sigle)}</div>
        <div class="dos__tete"><h3 class="dos__titre">${esc(jeu.titre)}</h3></div>
        <div class="dos__badges">
          ${etat.montrerStatuts ? `<span class="dos__badge dos__badge--${esc(jeu.statut)}">${esc(STATUTS[jeu.statut] || "—")}</span>` : ""}
          ${jeu.region ? `<span class="dos__badge">${esc(jeu.region)}</span>` : ""}
          ${standard ? `<span class="dos__badge">${esc(standard)}</span>` : ""}
          <span class="dos__badge">${esc(ETATS_COURTS[jeu.etat] || "—")}</span>
        </div>
        <div class="dos__espace"></div>
        <div class="dos__cartes">
          <div class="dos__carte"><span class="dos__lib">Acheté le</span><strong>${esc(date)}</strong></div>
          <div class="dos__carte"><span class="dos__lib">Prix payé</span><strong>${esc(prix)}</strong></div>
        </div>
        <p class="dos__notes">${esc(jeu.notes || "Aucune note pour l'instant.")}</p>
        <div class="dos__bas">
          <span class="code-barre"></span>
          <span class="dos__standard">${esc(standard || Machine.cfg.sigle)}</span>
        </div>
      </div>
    </div>`;
}

/* Il n'existe pas de capture d'écran pour tous les jeux. Si elle manque on
   essaie la jaquette, et si elle manque aussi on enlève l'image : il reste
   le fond dégradé, qui est déjà joli. */
function gererFondDos(face, jeu) {
  const img = face.querySelector(".dos__fond");
  if (!img) return;
  let essais = 0;
  img.addEventListener("error", () => {
    if (essais++ === 0) img.src = Catalogue.urlJaquette(jeu.fichier);
    else img.remove();
  });
}

/* Met à jour le verso quand on modifie le jeu (sans recréer tout le boîtier) */
function rafraichirDos(boitier, jeu) {
  const face = boitier.querySelector(".face--arriere");
  face.innerHTML = htmlDos(jeu, true);
  gererFondDos(face, jeu);
}

/* ---------- Interactions ---------- */

/* Angles du boîtier au repos, en degrés.
   Avec rotateY, un angle POSITIF éloigne le côté droit et rapproche le côté
   gauche : on voit donc la TRANCHE (qui est à gauche). Un angle négatif
   montrerait la charnière noire de l'autre côté. */
const REPOS = { ry: 26, rx: 4 };

/* Effet "carte qui penche" : le boîtier suit la souris.
   L'inclinaison est CENTRÉE sur l'angle de repos : le même écart vers la
   gauche et vers la droite (±18°). Avant, un décalage de -12° mal placé dans
   la formule faisait pencher plus d'un côté que de l'autre. */
/* On utilise zone.onpointermove = … et pas addEventListener : la même zone (l'aperçu de la
   fenêtre d'ajout) reçoit un NOUVEAU boîtier à chaque lettre tapée. Avec addEventListener,
   les anciens écouteurs s'empileraient (des centaines, qui tournent tous à chaque mouvement).
   Une propriété "on…", elle, remplace simplement l'ancien écouteur. */
function activerInclinaison(zone, boitier) {
  const corps = boitier.querySelector(".boitier__corps");
  zone.onpointermove = e => {
    const r = zone.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;  // de -0.5 (gauche) à +0.5 (droite)
    const y = (e.clientY - r.top) / r.height - 0.5;  // de -0.5 (haut) à +0.5 (bas)
    corps.style.setProperty("--ry", (REPOS.ry + x * 36) + "deg");
    corps.style.setProperty("--rx", (REPOS.rx - y * 20) + "deg");
    boitier.style.setProperty("--brillance", (x + 0.5) * 100 + "%");
  };
  zone.onpointerleave = () => {
    corps.style.removeProperty("--ry");
    corps.style.removeProperty("--rx");
  };
}

/* Rotation à la main (glisser) + bouton retourner.
   Renvoie un objet avec la fonction retourner() pour le bouton. */
function activerRotation(scene, boitier) {
  const corps = boitier.querySelector(".boitier__corps");
  const repos = REPOS.ry + 8;     // un peu plus tourné que dans la liste, pour bien voir la tranche
  let ry = repos, rx = 6;         // angles actuels, en degrés
  let depart = null;              // position de la souris au début du glissé

  function appliquer() {
    corps.style.setProperty("--ry", ry + "deg");
    corps.style.setProperty("--rx", rx + "deg");
  }

  // "scene.on… =" et pas addEventListener : la scène de la fiche est la même pour tous les jeux,
  // les écouteurs des jeux ouverts avant s'empileraient (voir activerInclinaison)
  scene.onpointerdown = e => {
    depart = { x: e.clientX, y: e.clientY, ry, rx };
    scene.setPointerCapture(e.pointerId); // on continue de suivre même hors de la zone
    boitier.classList.add("en-main");     // coupe la transition : ça suit le doigt
  };
  scene.onpointermove = e => {
    if (!depart) return;
    ry = depart.ry + (e.clientX - depart.x) * 0.6;
    rx = Math.max(-35, Math.min(35, depart.rx - (e.clientY - depart.y) * 0.4));
    appliquer();
  };
  const lacher = () => {
    depart = null;
    boitier.classList.remove("en-main");
  };
  scene.onpointerup = lacher;
  scene.onpointercancel = lacher;

  // Petite entrée en scène : le boîtier arrive en tournant
  ry = -200;
  appliquer();
  requestAnimationFrame(() => requestAnimationFrame(() => { ry = repos; appliquer(); }));

  return {
    retourner() {
      ry += 180;
      appliquer();
    }
  };
}

/* =====================================================================
   wishlist.js — la liste des jeux que tu CHERCHES (pour les brocantes)
   ---------------------------------------------------------------------
   Ce fichier fait deux choses :
     1. "Wishlist" : les données, enregistrées dans le localStorage comme
        la collection (même principe, une autre clé).
     2. L'affichage de la fenêtre wishlist (recherche, liste, boutons).

   Il est chargé APRÈS app.js, car il réutilise ce qu'app.js définit :
   $() (raccourci pour getElementById), ouvrirFenetre(), notifier()...

   Un élément de la wishlist ressemble à ça :
   {
     id: "lq3k9x2ab",
     titre: "Ico",
     fichier: "Ico (Europe) (En,Fr,De,Es,It).png",   pour afficher la jaquette (ou null)
     region: "Europe",
     prixMax: 20,        le prix au-dessus duquel tu ne l'achètes pas (ou null)
     note: "version PAL, avec la notice",
     ajouteLe: 1732567890123
   }
   ===================================================================== */

// Une wishlist par console : "suiviPs2.wishlist" (PS2) ou "suiviPs2.wii.wishlist" (Wii)
const cleWishlist = () => Machine.cle("wishlist");

const Wishlist = {
  items: [],

  charger() {
    try {
      const texte = localStorage.getItem(cleWishlist());
      const lus = texte ? JSON.parse(texte) : [];
      this.items = Array.isArray(lus) ? lus.filter(j => j && typeof j.titre === "string" && typeof j.id === "string") : [];
    } catch (e) {
      this.items = [];
    }
  },

  sauver() {
    try {
      enregistrerListe("wishlist", Machine.id, this.items);   // localStorage + envoi en ligne (synchro.js)
    } catch (e) {
      this.charger();   // même chose que Collection.sauver (collection.js)
      notifier("Pas pu enregistrer : " + e.message + ". Exporte ta collection pour la mettre à l'abri.");
      throw e;
    }
    etat.souhaitsModifies = true;   // app.js redessinera la page principale (jeux grisés) à la fermeture de la fenêtre
  },

  ajouter(jeu) {
    const nouveau = { prixMax: null, note: "", ...jeu, id: nouvelId(), ajouteLe: Date.now() };
    this.items.push(nouveau);
    this.sauver();
    return nouveau;
  },

  modifier(id, changements) {
    const item = this.trouver(id);
    if (!item) return;
    Object.assign(item, changements);
    this.sauver();
  },

  retirer(id) {
    this.items = this.items.filter(i => i.id !== id);
    this.sauver();
  },

  trouver(id) {
    return this.items.find(i => i.id === id);
  },

  contient(titre) {
    return this.items.some(i => i.titre === titre);
  },

  /* Met un jeu dans la wishlist, ou l'en retire s'il y est déjà ("basculer").
     Sert à l'étoile ★ des résultats de la fenêtre "Ajouter un jeu".
     Renvoie true si le jeu est maintenant dans la wishlist. */
  basculer(jeu) {
    const present = this.items.find(i => i.titre === jeu.titre);
    if (present) {
      this.retirer(present.id);
      return false;
    }
    this.ajouter(jeu);
    return true;
  },

  /* La liste sous forme de texte, pour la copier et l'envoyer par message
     ou la coller dans une note du téléphone avant d'aller en brocante */
  enTexte() {
    const lignes = this.items.map(i => {
      let ligne = "- " + i.titre;
      if (i.region) ligne += " (" + i.region + ")";
      if (i.prixMax != null) ligne += " — max " + i.prixMax + " €";
      if (i.note) ligne += " — " + i.note;
      return ligne;
    });
    return "Wishlist " + Machine.cfg.nom + " (" + this.items.length + ")\n" + lignes.join("\n");
  }
};

/* =========================== AFFICHAGE =========================== */

// Le petit chiffre sur le bouton de l'en-tête
function afficherCompteurWishlist() {
  const n = Wishlist.items.length;
  $("compteur-wishlist").textContent = n;
  $("compteur-wishlist").hidden = n === 0;
}

// La liste des jeux recherchés
function afficherWishlist() {
  afficherCompteurWishlist();
  const zone = $("wish-liste");
  $("wish-total").textContent = Wishlist.items.length + (Wishlist.items.length > 1 ? " jeux recherchés" : " jeu recherché");
  $("btn-wish-copier").disabled = Wishlist.items.length === 0;

  if (Wishlist.items.length === 0) {
    zone.innerHTML = `<p class="aucun">Ta wishlist est vide. Cherche un jeu ci-dessus pour l'ajouter.</p>`;
    return;
  }

  zone.innerHTML = "";
  // Les derniers ajoutés en premier
  for (const item of [...Wishlist.items].sort((a, b) => b.ajouteLe - a.ajouteLe)) {
    const possede = Collection.combienDe(item.titre);
    const ligne = document.createElement("div");
    ligne.className = "wish-ligne";
    ligne.innerHTML = `
      <span class="wish-ligne__image">
        ${item.fichier ? `<img src="${esc(Catalogue.urlJaquette(item.fichier))}" alt="" loading="lazy">` : ""}
      </span>
      <div class="wish-ligne__corps">
        <strong class="wish-ligne__titre">${esc(item.titre)}</strong>
        ${possede ? `<span class="wish-ligne__deja">✓ Tu l'as déjà en collection</span>` : ""}
        <div class="wish-ligne__champs">
          <label class="wish-prix">Max
            <input class="champ" type="number" min="0" max="999999" step="0.5" placeholder="—" value="${esc(item.prixMax ?? "")}" data-champ="prixMax">
            €
          </label>
          <input class="champ wish-note" type="text" maxlength="${LIMITES.notes}" placeholder="Note : version, état voulu…" value="${esc(item.note || "")}" data-champ="note">
        </div>
      </div>
      <div class="wish-ligne__actions">
        <button class="btn btn--principal" data-action="trouve" title="Le mettre dans ma collection">Trouvé !</button>
        <button class="btn btn--discret" data-action="retirer" title="Retirer de la wishlist" aria-label="Retirer ${esc(item.titre)} de la wishlist">✕</button>
      </div>`;

    // "change" se déclenche quand on quitte un champ après l'avoir modifié
    ligne.querySelectorAll("[data-champ]").forEach(champ => {
      champ.addEventListener("change", () => {
        // validé comme à l'import (collection.js) : la base en ligne refuserait un prix ou une note hors limites
        const valeur = champ.dataset.champ === "prixMax"
          ? prixValide(champ.value)
          : texteValide(champ.value, LIMITES.notes);
        Wishlist.modifier(item.id, { [champ.dataset.champ]: valeur });
      });
    });
    ligne.querySelector('[data-action="trouve"]').addEventListener("click", () => wishlistTrouve(item.id));
    ligne.querySelector('[data-action="retirer"]').addEventListener("click", () => {
      Wishlist.retirer(item.id);
      afficherWishlist();
      afficherResultatsWishlist();   // le jeu redevient ajoutable dans la recherche
    });
    zone.appendChild(ligne);
  }
}

// "Trouvé !" : le jeu quitte la wishlist et entre dans la collection
function wishlistTrouve(id) {
  const item = Wishlist.trouver(id);
  if (!item) return;
  const nouveau = Collection.ajouter({
    titre: item.titre,
    fichier: item.fichier,
    region: item.region,
    etat: "complet",
    statut: "pas-commence",
    prix: null,
    dateAchat: "",
    notes: item.note || ""
  });
  Wishlist.retirer(id);
  etat.dernierAjout = nouveau.id;      // pour que le jeu brille dans la collection
  afficherWishlist();
  afficherResultatsWishlist();
  afficherCollection();
  notifier(item.titre + " ajouté à ta collection — ouvre sa fiche pour noter le prix et l'état");
}

/* ======================= RECHERCHE DANS LE CATALOGUE ======================= */

function afficherResultatsWishlist() {
  const zone = $("wish-resultats");
  const texte = texteValide($("wish-recherche").value, LIMITES.titre);
  if (!Catalogue.pret) {
    zone.innerHTML = texte ? `<p class="aucun">Le catalogue est encore en cours de chargement…</p>` : "";
    return;
  }

  // Recherche vide : on n'affiche rien (la liste des jeux voulus est juste en dessous).
  // Sinon : le résultat de la recherche (8 au maximum, pour garder la place pour la liste).
  if (!texte) { zone.innerHTML = ""; return; }
  const jeux = Catalogue.chercher(texte).slice(0, 8);

  zone.innerHTML = "";
  jeux.forEach(jeu => {
    const v = jeu.versions[0];
    const dejaVoulu = Wishlist.contient(jeu.titre);
    const possede = Collection.combienDe(jeu.titre);
    const ligne = document.createElement("div");
    ligne.className = "wish-resultat";
    ligne.innerHTML = `
      <span class="wish-resultat__image"><img src="${esc(Catalogue.urlJaquette(v.fichier))}" alt="" loading="lazy"></span>
      <span class="wish-resultat__titre">${esc(jeu.titre)}
        ${possede ? `<small>✓ déjà en collection</small>` : ""}
      </span>
      <button class="btn" ${dejaVoulu ? "disabled" : ""}>${dejaVoulu ? "Déjà dans la liste" : "+ Wishlist"}</button>`;
    ligne.querySelector("button").addEventListener("click", () => {
      Wishlist.ajouter({ titre: jeu.titre, fichier: v.fichier, region: v.region });
      afficherWishlist();
      afficherResultatsWishlist();
      notifier(jeu.titre + " ajouté à ta wishlist");
    });
    zone.appendChild(ligne);
  });

  // Un jeu introuvable dans le catalogue : on peut l'ajouter tel quel
  const manuel = document.createElement("button");
  manuel.className = "lien";
  manuel.textContent = "+ Ajouter « " + texte + " » tel quel à la wishlist";
  manuel.addEventListener("click", () => {
    Wishlist.ajouter({ titre: texte, fichier: null, region: "" });
    $("wish-recherche").value = "";
    afficherWishlist();
    afficherResultatsWishlist();
    notifier(texte + " ajouté à ta wishlist");
  });
  zone.appendChild(manuel);
}

/* ============================ BOUTONS ============================ */

function ouvrirWishlist() {
  ouvrirFenetre("fenetre-wishlist");
  afficherWishlist();
  afficherResultatsWishlist();
  $("wish-recherche").focus();
}

// Appelée par app.js quand le catalogue vient de finir de charger, ou après un import
function rafraichirWishlist() {
  afficherWishlist();
  afficherResultatsWishlist();
}

let minuterieWish;
$("wish-recherche").addEventListener("input", () => {
  clearTimeout(minuterieWish);
  minuterieWish = setTimeout(afficherResultatsWishlist, 150);   // même astuce que la recherche d'ajout
});

$("btn-wishlist").addEventListener("click", ouvrirWishlist);

$("btn-wish-copier").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(Wishlist.enTexte());
    notifier("Liste copiée : colle-la dans une note ou un message");
  } catch (e) {
    notifier("Copie impossible depuis ce navigateur");
  }
});

/* =========================== DÉMARRAGE =========================== */
Wishlist.charger();
afficherCompteurWishlist();
afficherCollection();   // app.js a déjà dessiné la page avant que la wishlist soit chargée : on la redessine avec les jeux recherchés

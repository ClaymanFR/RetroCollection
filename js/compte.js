/* =====================================================================
   compte.js — se connecter avec Google (grâce à Supabase)
   ---------------------------------------------------------------------
   Le site ne parle JAMAIS directement à Google. Le trajet est :

     ton site ──"Se connecter"──▶ Supabase ──▶ Google (tu choisis ton compte)
         ▲                                            │
         └──── tu reviens connecté ◀── Supabase ◀─────┘

   La bibliothèque Supabase (chargée dans index.html, juste avant ce fichier)
   s'occupe de tout : elle crée la variable globale "supabase", avec
   laquelle on fabrique un "client" relié à TON projet.

   Les deux valeurs ci-dessous sont PUBLIQUES, c'est normal qu'elles soient
   dans le code (et sur GitHub) :
     - l'URL du projet ;
     - la clé "publishable" : elle permet seulement de frapper à la porte.
   La vraie protection, ce sont les GRANT et la RLS de la base
   (voir supabase/schema.sql). Les secrets (Client secret Google, clé
   "secret" de Supabase) ne vont JAMAIS ici.

   ⚠ Le login ne marche pas en double-cliquant sur index.html (adresse
   file://) : il faut lancer le site avec Live Server (http://127.0.0.1:5500).

   Une fois connecté, ta collection est synchronisée avec la base :
   c'est synchro.js qui s'en occupe (compte.js le prévient à chaque
   connexion / déconnexion).
   ===================================================================== */

const SUPABASE_URL = "https://lizjromsueumesqiqhdz.supabase.co";
const SUPABASE_CLE = "sb_publishable_eLl80XA0icvklv_CPtdz0w_9xY9s_1i";

const Compte = {
  client: null,        // le client Supabase (null si la bibliothèque n'a pas pu se charger)
  utilisateur: null,   // l'utilisateur connecté, ou null

  init() {
    // Sans internet, la bibliothèque (sur un CDN) ne se charge pas : on cache simplement le bouton.
    if (!window.supabase) {
      $("compte").hidden = true;
      return;
    }

    // Au retour de Google, l'adresse contient "?code=..." : on s'en souvient
    // pour afficher "Connecté" une seule fois (et pas à chaque rechargement).
    this.arriveDeGoogle = new URLSearchParams(location.search).has("code");

    this.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLE, {
      // "pkce" : au retour de Google, l'adresse contient un code à usage unique
      // (?code=...) que la bibliothèque échange contre une session. C'est la
      // méthode recommandée pour un site dans le navigateur.
      auth: { flowType: "pkce" }
    });

    // onAuthStateChange est appelé au démarrage (session retrouvée ou non),
    // puis à chaque connexion / déconnexion. C'est LE seul endroit où on
    // met à jour l'utilisateur et le bouton : tout passe par là.
    this.client.auth.onAuthStateChange((evenement, session) => {
      this.utilisateur = session ? session.user : null;
      afficherCompte();
      // Connexion ou page rechargée : on lit la base et on la fusionne avec cet appareil (synchro.js).
      // setTimeout(…, 0) = "juste après" : Supabase demande de ne pas l'appeler directement
      // depuis ce rappel, sinon ses requêtes peuvent se bloquer mutuellement.
      setTimeout(() => Synchro.changementDeCompte(), 0);
      if (this.arriveDeGoogle && session) {
        notifier("Connecté : " + this.nom());
        // On enlève "?code=..." de la barre d'adresse (il ne sert qu'une fois)
        history.replaceState(null, "", location.pathname);
      }
      this.arriveDeGoogle = false;
    });
  },

  async seConnecter() {
    if (location.protocol === "file:") {
      notifier("Lance le site avec Live Server pour te connecter (pas en double-clic).");
      return;
    }
    const { error } = await this.client.auth.signInWithOAuth({
      provider: "google",
      // Où revenir après Google : cette page-ci. Cette adresse doit être dans
      // Supabase → Authentication → URL Configuration → Redirect URLs.
      options: { redirectTo: location.origin + location.pathname }
    });
    // Si tout va bien, le navigateur part chez Google : la suite n'est pas exécutée.
    if (error) notifier("Connexion impossible : " + error.message);
  },

  async seDeconnecter() {
    // On envoie d'abord ce qui attend encore. Si ça échoue (pas d'internet), rien n'est perdu :
    // les changements restent sur cet appareil et partiront à ta prochaine connexion.
    const toutEnvoye = await Synchro.avantDeconnexion();
    const { error } = await this.client.auth.signOut();
    if (error) notifier("Déconnexion impossible : " + error.message);
    else notifier(toutEnvoye ? "Tu es déconnecté. Ta collection reste aussi sur cet appareil."
                             : "Tu es déconnecté. Certains changements n'ont pas pu être envoyés : ils partiront à ta prochaine connexion.");
  },

  // Le prénom et nom donnés par Google (ou l'e-mail s'il n'y en a pas)
  nom() {
    const infos = this.utilisateur?.user_metadata || {};
    return infos.full_name || infos.name || this.utilisateur?.email || "";
  }
};

/* Le bouton en haut à droite : "Se connecter avec Google", ou la photo et
   le nom de la personne connectée avec un bouton "Se déconnecter".
   On utilise textContent (et pas innerHTML) pour le nom : un nom qui
   contiendrait du HTML serait affiché tel quel, jamais exécuté. */
function afficherCompte() {
  const connecte = Boolean(Compte.utilisateur);
  $("btn-connexion").hidden = connecte;
  $("compte-connecte").hidden = !connecte;
  if (!connecte) return;

  const infos = Compte.utilisateur.user_metadata || {};
  $("compte-nom").textContent = Compte.nom();
  const avatar = $("compte-avatar");
  // La photo vient du compte Google : on n'accepte qu'une adresse https (jamais "javascript:", "data:"...)
  if (typeof infos.avatar_url === "string" && infos.avatar_url.startsWith("https://")) {
    avatar.src = infos.avatar_url;
    avatar.hidden = false;
  } else {
    avatar.hidden = true;
  }
}

$("btn-connexion").addEventListener("click", () => Compte.seConnecter());
$("btn-deconnexion").addEventListener("click", () => Compte.seDeconnecter());

Compte.init();

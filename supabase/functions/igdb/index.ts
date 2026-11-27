// =====================================================================
// supabase/functions/igdb/index.ts — l'intermédiaire entre ton site et IGDB
// ---------------------------------------------------------------------
// Une "Edge Function" est un petit programme qui tourne sur les serveurs de
// Supabase (pas dans le navigateur). On en a besoin pour deux raisons :
//   1. IGDB demande un SECRET (celui de ton application Twitch). Il ne peut
//      pas être dans le site, qui sera public sur GitHub. Ici, il est lu dans
//      les "secrets" de Supabase : Deno.env.get("IGDB_CLIENT_SECRET").
//   2. IGDB refuse les appels qui viennent directement d'un navigateur.
//
//   ton site ──(connecté)──▶ cette fonction ──(avec le secret)──▶ IGDB
//
// Ce fichier est en TypeScript : du JavaScript où l'on écrit aussi le TYPE
// des variables (": string", ": number"...). Ça aide à repérer les erreurs.
// Il tourne avec Deno (un cousin de Node.js), d'où "Deno.serve" et "Deno.env".
//
// Ce que la fonction accepte (en POST, en JSON) :
//   { "console": "ps2" ou "wii", "titres": ["Ico", "Okami", ...] }   (10 titres max)
// Ce qu'elle renvoie :
//   { "resultats": [ { "titre": "Ico", "jeu": { nom, annee, genres, ... } ou null }, ... ] }
//
// Elle n'accepte QUE les utilisateurs connectés : un inconnu ne peut pas
// épuiser ton quota IGDB (4 requêtes par seconde).
// =====================================================================

// Les numéros des consoles dans IGDB
const PLATEFORMES: Record<string, number> = { ps2: 8, wii: 5 };
const MAX_TITRES = 10;   // au plus 10 titres par appel (IGDB limite à 4 requêtes par seconde)

// SÉCURITÉ : les sites qui ont le droit d'appeler cette fonction depuis un navigateur (CORS).
// Un autre site ne pourra pas l'utiliser. Une "origine", c'est seulement le début de l'adresse
// (protocole + nom du site), sans le chemin : "/RetroCollection/" n'en fait pas partie.
// Après chaque changement de cette liste, il faut redéployer la fonction.
const ORIGINES = [
  "https://claymanfr.github.io",   // le site en ligne (GitHub Pages)
  "http://127.0.0.1:5500",         // Live Server, pour travailler sur ton ordinateur
  "http://localhost:5500",
];

// Le navigateur demande d'abord la permission d'appeler la fonction depuis ton site (CORS)
function cors(req: Request) {
  const origine = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINES.includes(origine) ? origine : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function repondre(req: Request, corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...cors(req), "Content-Type": "application/json" },
  });
}

/* ---------- SÉCURITÉ : pas plus de 30 appels par minute et par personne ----------
   Sinon quelqu'un de connecté pourrait appeler la fonction en boucle, et Twitch pourrait
   bloquer ton application IGDB. (Le compteur est gardé en mémoire : il repart à zéro quand
   la fonction "s'endort", ce qui suffit pour arrêter un abus.) */
const appelsParPersonne = new Map<string, number[]>();
function tropDAppels(userId: string): boolean {
  const maintenant = Date.now();
  const recents = (appelsParPersonne.get(userId) || []).filter(t => maintenant - t < 60000);
  recents.push(maintenant);
  appelsParPersonne.set(userId, recents);
  return recents.length > 30;
}

/* ---------- Le jeton Twitch ----------
   Pour parler à IGDB, il faut un jeton (valable ~60 jours), obtenu avec le Client ID et
   le secret. On le garde en mémoire tant que la fonction reste "réveillée", pour ne pas
   en redemander un à chaque appel. */
let jeton: { valeur: string; expire: number } | null = null;

async function jetonTwitch(clientId: string, secret: string): Promise<string> {
  if (jeton && Date.now() < jeton.expire) return jeton.valeur;
  const params = new URLSearchParams({ client_id: clientId, client_secret: secret, grant_type: "client_credentials" });
  const rep = await fetch("https://id.twitch.tv/oauth2/token?" + params, { method: "POST" });
  if (!rep.ok) throw new Error("Twitch refuse le Client ID ou le secret (" + rep.status + ")");
  const donnees = await rep.json();
  jeton = { valeur: donnees.access_token, expire: Date.now() + (donnees.expires_in - 3600) * 1000 };
  return jeton.valeur;
}

/* ---------- Vérifier que la personne est connectée ----------
   Le site envoie le jeton de connexion de l'utilisateur (Authorization: Bearer ...).
   On demande à Supabase à qui il appartient : s'il n'est pas valide, on refuse.
   Renvoie l'id de l'utilisateur, ou null. */
async function utilisateurConnecte(req: Request): Promise<string | null> {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const cle = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  const rep = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
    headers: { Authorization: auth, apikey: cle },
  });
  if (!rep.ok) return null;
  const utilisateur = await rep.json().catch(() => null);
  return typeof utilisateur?.id === "string" ? utilisateur.id : null;
}

/* ---------- Choisir le bon jeu parmi les résultats ----------
   La recherche d'IGDB renvoie plusieurs jeux : on garde celui dont le nom ressemble
   le plus au titre demandé (mêmes mots), et en cas d'égalité le plus noté. */
const normaliser = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

function ressemblance(a: string, b: string): number {
  const na = normaliser(a), nb = normaliser(b);
  if (na === nb) return 1;
  const ma = new Set(na.split(" ")), mb = new Set(nb.split(" "));
  const communs = [...ma].filter(m => mb.has(m)).length;
  return communs / new Set([...ma, ...mb]).size;   // 1 = mêmes mots, 0 = rien en commun
}

// deno-lint-ignore no-explicit-any
type JeuIgdb = any;

function meilleur(titre: string, jeux: JeuIgdb[]): JeuIgdb | null {
  let choix = null, score = 0.34;   // en dessous d'un tiers de mots en commun : ce n'est pas le bon jeu
  for (const j of jeux) {
    const s = ressemblance(titre, j.name) + (j.total_rating_count || 0) / 100000;
    if (s > score) { choix = j; score = s; }
  }
  return choix;
}

/* ---------- Ne renvoyer au site que ce dont il a besoin ---------- */
function simplifier(j: JeuIgdb, plateforme: number) {
  const societes = j.involved_companies || [];
  const nom = (c: JeuIgdb) => c?.company?.name;
  return {
    igdbId: j.id,
    nom: j.name,
    annee: j.first_release_date ? new Date(j.first_release_date * 1000).getUTCFullYear() : null,
    genres: (j.genres || []).map((g: JeuIgdb) => g.name),
    themes: (j.themes || []).map((t: JeuIgdb) => t.name),
    modes: (j.game_modes || []).map((m: JeuIgdb) => m.name),
    series: [...(j.franchises || []), ...(j.collections || [])].map((s: JeuIgdb) => s.name),
    editeur: nom(societes.find((c: JeuIgdb) => c.publisher)) || null,
    developpeur: nom(societes.find((c: JeuIgdb) => c.developer)) || null,
    note: j.total_rating ? Math.round(j.total_rating) : null,          // sur 100
    nbNotes: j.total_rating_count || 0,
    resume: j.summary || null,                                          // en anglais
    jaquette: j.cover?.image_id ? "https://images.igdb.com/igdb/image/upload/t_cover_big/" + j.cover.image_id + ".jpg" : null,
    url: j.url || null,
    // Les "jeux similaires" d'IGDB, en gardant seulement ceux de la même console
    similaires: (j.similar_games || [])
      .filter((s: JeuIgdb) => (s.platforms || []).includes(plateforme))
      .map((s: JeuIgdb) => s.name),
  };
}

const CHAMPS = [
  "name", "first_release_date", "genres.name", "themes.name", "game_modes.name",
  "franchises.name", "collections.name", "involved_companies.publisher", "involved_companies.developer",
  "involved_companies.company.name", "total_rating", "total_rating_count", "summary", "cover.image_id",
  "url", "similar_games.name", "similar_games.platforms",
].join(",");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return repondre(req, { erreur: "Utilise POST" }, 405);

  try {
    const userId = await utilisateurConnecte(req);
    if (!userId) return repondre(req, { erreur: "Connecte-toi pour utiliser IGDB" }, 401);
    if (tropDAppels(userId)) return repondre(req, { erreur: "Trop de recherches d'un coup : réessaie dans une minute" }, 429);

    const clientId = Deno.env.get("IGDB_CLIENT_ID");
    const secret = Deno.env.get("IGDB_CLIENT_SECRET");
    if (!clientId || !secret) return repondre(req, { erreur: "Secrets IGDB_CLIENT_ID / IGDB_CLIENT_SECRET manquants dans Supabase" }, 500);

    // On vérifie ce que le site envoie (on ne fait jamais confiance à ce qui vient de l'extérieur)
    const corps = await req.json().catch(() => ({}));
    const plateforme = PLATEFORMES[corps.console];
    const titres: string[] = Array.isArray(corps.titres)
      ? corps.titres.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim().slice(0, 150))
      : [];
    if (!plateforme) return repondre(req, { erreur: "console doit être \"ps2\" ou \"wii\"" }, 400);
    if (!titres.length || titres.length > MAX_TITRES) return repondre(req, { erreur: "Entre 1 et " + MAX_TITRES + " titres" }, 400);

    const entetes = { "Client-ID": clientId, Authorization: "Bearer " + (await jetonTwitch(clientId, secret)) };

    // Une recherche par titre, écrite dans le langage d'IGDB ("Apicalypse").
    // On enlève les guillemets et antislashs du titre pour qu'il ne puisse pas casser la requête.
    // (IGDB a aussi une "multiquery" pour tout demander d'un coup, mais elle ne renvoie rien avec "search".)
    const chercher = async (titre: string) => {
      const requete = `search "${titre.replace(/["\\]/g, " ")}"; fields ${CHAMPS}; where platforms = (${plateforme}); limit 8;`;
      const rep = await fetch("https://api.igdb.com/v4/games", { method: "POST", headers: entetes, body: requete });
      if (rep.status === 401) jeton = null;   // jeton expiré : on en redemandera un la prochaine fois
      if (!rep.ok) throw new Error("IGDB a répondu " + rep.status + " : " + (await rep.text()).slice(0, 200));
      return { requete, jeux: (await rep.json()) as JeuIgdb[] };
    };

    // IGDB accepte 4 requêtes par seconde : on envoie les titres par groupes de 4, une seconde d'écart
    const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
    const reponses: { requete: string; jeux: JeuIgdb[] }[] = [];
    for (let i = 0; i < titres.length; i += 4) {
      if (i > 0) await pause(1000);
      reponses.push(...await Promise.all(titres.slice(i, i + 4).map(chercher)));
    }

    const choix = titres.map((titre, i) => meilleur(titre, reponses[i].jeux));

    // DEUXIÈME CHANCE : les titres traduits. La recherche d'IGDB ne regarde que le nom principal
    // (souvent anglais) : "La Revanche des Sith" ne trouve pas "Revenge of the Sith". Mais IGDB
    // connaît aussi les noms des autres pays (alternative_names, game_localizations).
    // On y cherche la fin du titre (après le dernier ":"), sans les accents du début qui
    // pourraient différer ("Episode" / "Épisode").
    const traduire = async (titre: string): Promise<JeuIgdb | null> => {
      const morceaux = titre.split(/\s*:\s*|\s+-\s+/);
      const fin = morceaux[morceaux.length - 1];
      const fragment = (fin.split(" ").length >= 2 && fin.length >= 6 ? fin : titre).replace(/["\\]/g, " ");
      const noms: { game: number; name: string }[] = [];
      for (const endpoint of ["alternative_names", "game_localizations"]) {
        await pause(260);
        const rep = await fetch("https://api.igdb.com/v4/" + endpoint, {
          method: "POST", headers: entetes, body: `fields game, name; where name ~ *"${fragment}"*; limit 50;`,
        });
        if (rep.ok) noms.push(...(await rep.json()).filter((n: JeuIgdb) => n.game && n.name));
      }
      if (!noms.length) return null;
      // Les jeux qui portent ce nom ET qui existent sur la bonne console
      await pause(260);
      const ids = [...new Set(noms.map(n => n.game))].slice(0, 50);
      const rep = await fetch("https://api.igdb.com/v4/games", {
        method: "POST", headers: entetes,
        body: `fields ${CHAMPS}; where id = (${ids.join(",")}) & platforms = (${plateforme}); limit 50;`,
      });
      if (!rep.ok) return null;
      const jeux: JeuIgdb[] = await rep.json();
      // On garde celui dont un nom traduit ressemble le plus au titre demandé
      let meilleurJeu = null, score = 0.5;
      for (const j of jeux) {
        for (const n of noms.filter(n => n.game === j.id)) {
          const s = ressemblance(titre, n.name);
          if (s > score) { meilleurJeu = j; score = s; }
        }
      }
      return meilleurJeu;
    };
    // Chaque deuxième chance coûte 3 requêtes à IGDB : 3 au maximum par appel
    // (sinon 10 titres bidon = 40 requêtes, de quoi dépasser la limite d'IGDB)
    let secondesChances = 0;
    for (let i = 0; i < titres.length && secondesChances < 3; i++) {
      if (choix[i]) continue;
      secondesChances++;
      choix[i] = await traduire(titres[i]).catch(() => null);
    }

    const resultats = titres.map((titre, i) => ({ titre, jeu: choix[i] ? simplifier(choix[i], plateforme) : null }));
    // Mode diagnostic ({ debug: true }) : on renvoie aussi les requêtes et les noms trouvés par IGDB
    if (corps.debug) {
      return repondre(req, { resultats, diagnostic: reponses.map(r => ({ requete: r.requete, trouves: r.jeux.map(j => j.name) })) });
    }
    return repondre(req, { resultats });
  } catch (err) {
    return repondre(req, { erreur: (err as Error).message }, 500);
  }
});

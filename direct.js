// Scores en direct : direct.json (écrit par build.py) donne les matchs, le navigateur lit les scores NBA (ESPN) et EuroLeague (officiel).
(async () => {
  const racine = document.currentScript.dataset.racine, $ = s => document.querySelector(s);
  const page = $("#direct"), accueil = $("#direct-accueil"), menu = $("#direct-menu");
  const MIN = 6e4, H = 60 * MIN, T0 = Date.now();
  // Réglage de test : ?heure=2026-12-24T02:00:00Z montre la page comme à cette heure-là.
  const essai = Date.parse(new URLSearchParams(location.search).get("heure")), ecart = essai ? essai - T0 : 0;
  const maintenant = () => Date.now() + ecart;
  let M;
  try { M = (await (await fetch(racine + "direct.json")).json()).map(m => ({ ...m, t: Date.parse(m.t), e: "avant" })); }
  catch { if (page) page.innerHTML = "<p>Le programme n’a pas pu être chargé. Recharge la page dans un instant.</p>"; return; }

  const lire = async u => { const r = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(12000) }); if (!r.ok) throw r.status; const t = await r.text(); return t.trim() ? JSON.parse(t) : null; };
  const rang = n => n === 1 ? "1er" : n + "e";
  const horloge = s => { const [m, x] = String(s).split(":"); return x === undefined ? Math.floor(+m) + " s" : +m + ":" + x; };
  const jourUS = t => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(t).replaceAll("-", "");
  const suivi = m => m.nba || m.euro;

  function poser(m, e, a, b, detail) {
    a = Number(a); b = Number(b);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    m.bouge = m.e === "direct" && (a !== m.a || b !== m.b);
    Object.assign(m, { e, a, b, detail, lu: maintenant() });
  }
  async function euro(m) {
    const d = await lire(`https://live.euroleague.net/api/Header?gamecode=${m.euro}&seasoncode=${m.saison}`);
    if (!d) return;
    const q = parseInt(d.Quarter, 10), r = d.RemainingPartialTime || "", fini = r === "00:00";
    if (d.Live === true) poser(m, "direct", d.ScoreA, d.ScoreB, !q ? "En cours" : q > 4 ? "Prolongation, " + horloge(r) : fini && q === 2 ? "Mi-temps" : fini ? `Fin du ${rang(q)} quart-temps` : `${rang(q)} quart-temps, ${horloge(r)}`);
    else if (Number(d.ScoreA) + Number(d.ScoreB) > 0 && parseInt(d.GameTime, 10) >= 40) poser(m, "fini", d.ScoreA, d.ScoreB, "Terminé");
  }
  async function nba(jour, liste) {
    const d = await lire(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${jour}`);
    for (const x of d?.events || []) {
      const c = x.competitions[0].competitors, dom = c.find(k => k.homeAway === "home"), ext = c.find(k => k.homeAway === "away");
      const m = liste.find(m => (" " + dom.team.displayName).endsWith(" " + m.nba[0]) && (" " + ext.team.displayName).endsWith(" " + m.nba[1]));
      if (!m) continue;
      const s = x.status, n = s.type.name, q = s.period;
      if (/POSTPONED|CANCELED|SUSPENDED/.test(n)) { m.e = "reporte"; m.detail = n.includes("POSTPONED") ? "Reporté" : "Interrompu"; }
      else if (s.type.state === "post") poser(m, "fini", dom.score, ext.score, q > 4 ? "Terminé, après prolongation" : "Terminé");
      else if (s.type.state === "in") poser(m, "direct", dom.score, ext.score, n === "STATUS_HALFTIME" ? "Mi-temps" : q > 4 ? "Prolongation, " + horloge(s.displayClock) : n === "STATUS_END_PERIOD" ? `Fin du ${rang(q)} quart-temps` : `${rang(q)} quart-temps, ${horloge(s.displayClock)}`);
    }
  }
  async function releve() {
    const t = maintenant(), voulus = M.filter(m => suivi(m) && !/fini|reporte/.test(m.e) && m.t < t + 5 * MIN && m.t > t - 16 * H), jours = {};
    for (const m of voulus) if (m.nba) (jours[jourUS(m.t)] ??= []).push(m);
    const r = await Promise.allSettled([...voulus.filter(m => m.euro).map(euro), ...Object.entries(jours).map(([j, l]) => nba(j, l))]);
    return { demandes: r.length, ratees: r.filter(x => x.status === "rejected").length };
  }

  const heure = t => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", minute: "2-digit" }).format(t).replace(":", " h ").replace(/^0(\d)/, "$1");
  const jour = t => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric" }).format(t);
  function avant(m) {
    const d = Math.ceil((m.t - maintenant()) / MIN);
    return d <= 0 ? "Ça va commencer" : d < 60 ? `Dans ${d} min` : d < 720 ? `Dans ${Math.floor(d / 60)} h ${String(d % 60).padStart(2, "0")}` : "";
  }
  function carte(m) {
    const t = maintenant(), li = document.createElement("li"), score = m.a !== undefined;
    li.className = m.classe + (m.e === "direct" ? " en-jeu" : "") + (m.bouge ? " bouge" : "");
    const etat = m.e !== "avant" ? m.detail : t < m.t ? avant(m) : suivi(m) ? (t < m.t + 20 * MIN ? "Ça va commencer" : "Score indisponible pour l’instant") : t < m.t + 2.25 * H ? "Commencé, sans score en direct" : "Résultat sur le site au matin";
    const cote = (nom, s, gagne) => `<span class="${gagne ? "gagnant" : ""}">${nom}${score ? ` <b>${s}</b>` : ""}</span>`;
    const quand = (jour(m.t) === jour(t) ? "" : jour(m.t) + ", ") + heure(m.t);
    li.innerHTML = `<small><b>${m.champ}</b> · <time datetime="${new Date(m.t).toISOString()}">${quand}</time></small><p class="etat">${etat}</p><div class="score">${cote(m.d, m.a, m.a >= m.b || !score)}${cote(m.x, m.b, m.b >= m.a || !score)}</div>` + (m.e === "avant" && !suivi(m) && t > m.t ? `<div class="liens"><a href="${m.source}">Page officielle</a></div>` : "");
    return li;
  }
  function bloc(titre, liste, vide = "") {
    const s = document.createElement("section");
    s.className = "bloc"; s.innerHTML = `<h2>${titre}</h2>` + (liste.length ? "" : `<p class="sous">${vide}</p>`);
    if (liste.length) { const u = document.createElement("ul"); u.className = "matchs"; u.append(...liste.map(carte)); s.append(u); }
    return s;
  }
  function montrer(bilan) {
    const t = maintenant(), direct = M.filter(m => m.e === "direct").sort((a, b) => a.t - b.t);
    menu?.classList.toggle("allume", direct.length > 0);
    if (menu) menu.title = direct.length ? `${direct.length} match${direct.length > 1 ? "s" : ""} en cours` : "";
    if (accueil) { accueil.hidden = !direct.length; accueil.replaceChildren(); if (direct.length) { const s = bloc("En direct", direct.slice(0, 6)); s.insertAdjacentHTML("beforeend", '<a class="tous" href="direct.html">Tous les matchs du jour</a>'); accueil.append(s); } }
    if (!page) return;
    const attente = M.filter(m => m.e === "avant" && t >= m.t && t < m.t + 4 * H), prochains = M.filter(m => m.e === "avant" && m.t > t && m.t < t + 24 * H), finis = M.filter(m => /fini|reporte/.test(m.e) && m.t > t - 16 * H).sort((a, b) => b.t - a.t);
    const suivant = M.find(m => suivi(m) && m.t > t);
    const blocs = [bloc("En ce moment", direct, suivant ? `Aucun score en direct pour l’instant. Prochain match suivi : ${jour(suivant.t) === jour(t) ? "aujourd’hui" : jour(suivant.t)} à ${heure(suivant.t)}.` : "Aucun score en direct pour l’instant.")];
    if (attente.length) blocs.push(bloc("Commencés", attente));
    if (prochains.length) blocs.push(bloc("À venir", prochains));
    if (finis.length) blocs.push(bloc("Terminés", finis));
    page.replaceChildren(...blocs);
    const e = $("#direct-etat");
    e.textContent = bilan.ratees ? "Certains scores n’arrivent pas. Nouvel essai dans quelques instants." : `Mis à jour à ${heure(t)}. Les scores se rafraîchissent tout seuls.`;
  }
  let minuterie;
  async function tour() {
    clearTimeout(minuterie);
    const bilan = await releve();
    montrer(bilan);
    for (const m of M) m.bouge = false;
    minuterie = setTimeout(() => { if (!document.hidden) tour(); }, page ? 3e4 : MIN);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tour(); });
  tour();
})();

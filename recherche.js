// Recherche dans recherche.json : [type, titre, détail, adresse, autres noms]
const champ = document.querySelector("#q"), liste = document.querySelector("#trouve"), etat = document.querySelector("#etat");
const simple = t => t.toLowerCase().replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
let index = [];
function chercher() {
  const mots = simple(champ.value).split(" ").filter(Boolean);
  liste.replaceChildren();
  if (mots.join("").length < 2) { etat.textContent = "Tape au moins deux lettres."; return; }
  const trouves = index.map(l => {
    if (!mots.every(m => l.cle.includes(" " + m))) return null;
    return [mots.every(m => l.nom.includes(" " + m)) ? 0 : 1, l];
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);
  etat.textContent = trouves.length ? `${trouves.length} résultat${trouves.length > 1 ? "s" : ""}${trouves.length > 60 ? ", voici les 60 premiers" : ""}` : "Rien trouvé. Essaie le nom d’une équipe ou d’un joueur.";
  for (const [, l] of trouves.slice(0, 60)) {
    const li = document.createElement("li"), a = document.createElement("a"), type = document.createElement("small"), b = document.createElement("b"), p = document.createElement("span");
    a.href = l.url; type.textContent = l.type; b.textContent = l.titre; p.textContent = l.detail;
    a.append(type, b, p); li.append(a); liste.append(li);
  }
}
fetch("recherche.json").then(r => { if (!r.ok) throw r; return r.json(); }).then(d => {
  index = d.map(([type, titre, detail, url, aussi = ""]) => ({ type, titre, detail, url, nom: " " + simple(titre + " " + aussi), cle: " " + simple(titre + " " + aussi + " " + detail) }));
  champ.value = new URLSearchParams(location.search).get("q") || champ.value;
  if (champ.value) chercher();
  champ.addEventListener("input", chercher);
}).catch(() => { etat.textContent = "La recherche ne répond pas. Recharge la page."; });
document.querySelector("#chercher").addEventListener("submit", ev => { ev.preventDefault(); chercher(); });

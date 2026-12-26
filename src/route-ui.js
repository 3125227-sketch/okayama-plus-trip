let routeHubFilter = "all";
let newRouteStops = [];
let routeFavoriteReversed = false;
function routeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function routeFavorites() {
  try { const values = JSON.parse(localStorage.getItem("okatri_route_favorites") || "[]"); return Array.isArray(values) ? values : []; } catch (_) { return []; }
}
const routeAreaCities = {
  "岡山中心エリア": ["岡山市", "玉野市", "総社市", "加賀郡", "吉備中央町"],
  "東備エリア": ["備前市", "瀬戸内市", "赤磐市", "和気町"], "倉敷エリア": ["倉敷市", "早島町"],
  "井笠エリア": ["井原市", "笠岡市", "浅口市", "矢掛町", "里庄町"], "高梁エリア": ["高梁市"], "阿新エリア": ["新見市"],
  "津山エリア": ["津山市", "鏡野町", "久米南町", "美咲町"], "真庭エリア": ["真庭市", "新庄村"], "勝英エリア": ["美作市", "勝央町", "奈義町", "西粟倉村"]
};
function routeMatchesArea(route, area) {
  if (String(route.theme || "").includes(area)) return true;
  const cities = routeAreaCities[area] || [area], spots = parseArray(route.spots);
  const text = [route.theme, ...spots.map(spot => spot.area || "")].join(" ");
  if (cities.some(city => text.includes(city))) return true;
  return spots.some(spot => { const post = postsData.find(post => post.title === spot.name); const catalog = [...knownTouristSpots, ...osmTouristSpots].find(item => item.name === spot.name); return cities.some(city => String(post?.area || catalog?.area || "").includes(city)); });
}
function updateRouteHubHeader() {
  if (!document.getElementById("tabRouteHub")?.classList.contains("active")) return;
  document.getElementById("pageTitle").textContent = routeHubFilter === "favorite" ? "お気に入り" : routeHubFilter === "area" ? "エリア別" : "ルートすべて";
  document.getElementById("routeHubArea").hidden = routeHubFilter !== "area";
  document.getElementById("openNewRouteBtn").hidden = routeHubFilter === "favorite";
  document.getElementById("sortRouteFavoritesBtn").hidden = routeHubFilter !== "favorite";
}
function renderRouteHub() {
  const list = document.getElementById("routeHubList"); if (!list) return;
  const query = document.getElementById("routeHubSearch").value.trim().toLocaleLowerCase(), area = document.getElementById("routeHubArea").value, favorites = routeFavorites();
  let routes = [...sharedRoutesData];
  if (routeHubFilter === "favorite") { routes = routes.filter(route => favorites.includes(route.id)).sort((a, b) => favorites.indexOf(a.id) - favorites.indexOf(b.id)); if (routeFavoriteReversed) routes.reverse(); }
  if (routeHubFilter === "area") routes = routes.filter(route => routeMatchesArea(route, area));
  if (query) routes = routes.filter(route => [route.title, route.theme, route.desc, route.author, ...parseArray(route.spots).map(spot => spot.name)].some(value => String(value || "").toLocaleLowerCase().includes(query)));
  updateRouteHubHeader(); list.replaceChildren();
  if (!routes.length) { const empty = document.createElement("div"); empty.className = "empty-state route-hub-empty"; empty.textContent = routeHubFilter === "favorite" ? "お気に入りのルートはまだありません。" : "ルートはまだ投稿されていません。"; list.append(empty); return; }
  routes.forEach(route => {
    const spots = parseArray(route.spots).filter(spot => spot.kind !== "transport"), card = document.createElement("article"); card.className = "route-hub-card"; card.tabIndex = 0;
    const favorite = favorites.includes(route.id);
    card.innerHTML = `<div class="route-card-title-row"><div><h3>${routeText(route.title)}</h3><small>by ${routeText(route.author || "匿名")}</small></div><button type="button" class="route-favorite-btn ${favorite ? "active" : ""}" aria-label="お気に入り${favorite ? "から削除" : "に追加"}" aria-pressed="${favorite}"><i class="${favorite ? "fa-solid" : "fa-regular"} fa-star"></i></button></div><div class="route-card-summary"><strong>主な訪問地</strong><p>${routeText(spots.map(spot => spot.name).join("・") || route.desc || route.theme || "岡山県")}</p></div>`;
    card.addEventListener("click", () => openRouteDetail(route));
    card.addEventListener("keydown", event => { if (event.target === card && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openRouteDetail(route); } });
    card.querySelector(".route-favorite-btn").addEventListener("click", event => { event.stopPropagation(); const next = new Set(routeFavorites()); if (next.has(route.id)) next.delete(route.id); else next.add(route.id); try { localStorage.setItem("okatri_route_favorites", JSON.stringify([...next])); } catch (_) {} renderRouteHub(); });
    list.append(card);
  });
}
function moveNewRouteStop(from, to) {
  if (from === to || to < 0 || to >= newRouteStops.length || from < 0 || from >= newRouteStops.length) return;
  newRouteStops.splice(to, 0, newRouteStops.splice(from, 1)[0]); renderNewRouteStops();
}
function transportIcon(type) { return type === "鉄道" || type === "電車・バス" ? "train-subway" : type === "バス" ? "bus-simple" : type === "車" ? "car" : type === "自転車" ? "bicycle" : "person-walking"; }
function renderNewRouteStops() {
  const container = document.getElementById("newRouteStops"); container.replaceChildren();
  newRouteStops.forEach((spot, index) => {
    const row = document.createElement("div"); row.className = "new-route-stop"; row.dataset.index = index;
    row.innerHTML = `<button type="button" class="route-stop-delete" aria-label="${index + 1}番目を削除"><i class="fa-regular fa-trash-can"></i></button>${spot.kind === "transport" ? `<i class="fa-solid fa-${transportIcon(spot.transport)}"></i>` : ""}<span class="new-route-stop-name">${routeText(spot.name)}</span><button type="button" class="route-stop-grip" aria-label="${index + 1}番目を並べ替え。上下矢印キーでも移動できます" draggable="true"><i class="fa-solid fa-grip-vertical"></i></button>`;
    row.querySelector(".route-stop-delete").addEventListener("click", () => { newRouteStops.splice(index, 1); renderNewRouteStops(); });
    const grip = row.querySelector(".route-stop-grip");
    grip.addEventListener("keydown", event => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); const target = index + (event.key === "ArrowUp" ? -1 : 1); moveNewRouteStop(index, target); container.children[Math.max(0, Math.min(target, newRouteStops.length - 1))]?.querySelector(".route-stop-grip").focus(); } });
    grip.addEventListener("dragstart", event => { event.dataTransfer.setData("text/plain", String(index)); event.dataTransfer.effectAllowed = "move"; });
    row.addEventListener("dragover", event => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; });
    row.addEventListener("drop", event => { event.preventDefault(); const from = Number(event.dataTransfer.getData("text/plain")); if (Number.isInteger(from)) moveNewRouteStop(from, index); });
    grip.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse") return;
      event.preventDefault(); grip.setPointerCapture(event.pointerId); row.classList.add("reordering");
      const finish = release => { const target = document.elementFromPoint(release.clientX, release.clientY)?.closest(".new-route-stop"); row.classList.remove("reordering"); grip.removeEventListener("pointerup", finish); if (target) moveNewRouteStop(index, Number(target.dataset.index)); };
      grip.addEventListener("pointerup", finish, { once: true }); grip.addEventListener("pointercancel", () => { row.classList.remove("reordering"); grip.removeEventListener("pointerup", finish); }, { once: true });
    }); container.append(row);
  });
}
function openNewRoute() {
  if (!currentUser) { alert("ルートを投稿するにはログインが必要です"); return; }
  newRouteStops = []; document.getElementById("newRouteForm").reset(); document.getElementById("newRouteError").textContent = ""; renderNewRouteStops();
  const suggestions = document.getElementById("newRouteSpotSuggestions"); suggestions.replaceChildren();
  [...new Set([...postsData.map(post => post.title), ...knownTouristSpots.map(spot => spot.name), ...osmTouristSpots.map(spot => spot.name)].filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")).forEach(name => { const option = document.createElement("option"); option.value = name; suggestions.append(option); });
  document.getElementById("newRouteModal").classList.add("show");
}
function routeMapUrl(stops, transport) {
  const names = stops.filter(spot => spot.kind !== "transport").map(spot => spot.name);
  const params = new URLSearchParams({ api: "1", origin: names[0], destination: names[names.length - 1], travelmode: transport === "車" ? "driving" : transport === "自転車" ? "bicycling" : ["鉄道", "バス", "電車・バス"].includes(transport) ? "transit" : "walking" });
  if (names.length > 2) params.set("waypoints", names.slice(1, -1).join("|")); return `https://www.google.com/maps/dir/?${params}`;
}
document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("newRouteModal");
  document.getElementById("openNewRouteBtn").addEventListener("click", openNewRoute);
  document.getElementById("closeNewRouteBtn").addEventListener("click", () => modal.classList.remove("show"));
  document.getElementById("routeHubSearch").addEventListener("input", renderRouteHub); document.getElementById("routeHubArea").addEventListener("change", renderRouteHub);
  document.getElementById("sortRouteFavoritesBtn").addEventListener("click", () => { routeFavoriteReversed = !routeFavoriteReversed; renderRouteHub(); });
  document.querySelectorAll("[data-route-filter]").forEach(button => button.addEventListener("click", () => { routeHubFilter = button.dataset.routeFilter; document.querySelectorAll("[data-route-filter]").forEach(item => item.classList.toggle("active", item === button)); renderRouteHub(); }));
  const addStop = () => {
    const input = document.getElementById("newRouteSpotInput"), leg = document.getElementById("newRouteLegInput"), name = input.value.trim(), detail = leg.value.trim(); if (!name && !detail) return;
    const error = document.getElementById("newRouteError"); if (newRouteStops.filter(spot => spot.kind !== "transport").length >= 12 && name) { error.textContent = "スポットは12か所まで追加できます。"; return; }
    if (name) { const match = [...knownTouristSpots, ...osmTouristSpots].find(spot => spot.name === name) || postsData.find(post => post.title === name); newRouteStops.push({ name, kind: "spot", area: match?.area || "" }); }
    if (detail) newRouteStops.push({ name: detail, kind: "transport", transport: document.getElementById("newRouteLegTransport").value });
    input.value = ""; leg.value = ""; error.textContent = ""; renderNewRouteStops();
  };
  document.getElementById("addNewRouteSpotBtn").addEventListener("click", addStop);
  ["newRouteSpotInput", "newRouteLegInput"].forEach(id => document.getElementById(id).addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); addStop(); } }));
  document.getElementById("newRouteForm").addEventListener("submit", async event => {
    event.preventDefault(); const error = document.getElementById("newRouteError");
    if (document.getElementById("newRouteSpotInput").value.trim() || document.getElementById("newRouteLegInput").value.trim()) addStop();
    if (newRouteStops.filter(spot => spot.kind !== "transport").length < 2) { error.textContent = "立ち寄るスポットを2か所以上追加してください。"; return; }
    if (!currentUser || !db) { error.textContent = "投稿するにはログインと通信が必要です。"; return; }
    const title = document.getElementById("newRouteTitle").value.trim(); if (!title) { error.textContent = "タイトルを入力してください。"; return; }
    const button = document.getElementById("submitNewRouteBtn"); button.disabled = true; button.textContent = "投稿中..."; error.textContent = "";
    const area = document.getElementById("newRouteArea").value, transport = document.getElementById("newRouteTransport").value;
    const route = { id: generateUniqueId("route"), title, theme: area, desc: `想定交通手段：${transport}`, spots: newRouteStops.map(spot => ({ ...spot, desc: spot.kind === "transport" ? spot.transport : "" })), map_url: routeMapUrl(newRouteStops, transport), author: currentUser.nickname || currentUser.userId, user_id: currentUser.userId };
    try { const { error: dbError } = await db.from("shared_routes").insert([route]); if (dbError) throw dbError; sharedRoutesData.unshift(route); modal.classList.remove("show"); routeHubFilter = "all"; document.querySelectorAll("[data-route-filter]").forEach(item => item.classList.toggle("active", item.dataset.routeFilter === "all")); document.getElementById("routeHubSearch").value = ""; renderRouteHub(); renderDiscoverRoutes(); openRouteDetail(route); }
    catch (failure) { error.textContent = "ルートを投稿できませんでした。通信状態を確認してもう一度お試しください。"; console.error("Route publish failed", failure); }
    finally { button.disabled = false; button.textContent = "投稿する"; }
  });
  document.getElementById("feedSearchBtn").addEventListener("click", () => { document.querySelector('[data-tab="tabAccounts"]')?.click(); document.getElementById("discoverSearchInput")?.focus(); });
});

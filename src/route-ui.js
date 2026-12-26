// Figma のルート一覧と、スポットを順番に指定する投稿フォーム。
let routeHubFilter = "all";
let newRouteStops = [];

function routeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function routeFavorites() {
  try { return JSON.parse(localStorage.getItem("okatri_route_favorites") || "[]"); } catch (_) { return []; }
}

function renderRouteHub() {
  const list = document.getElementById("routeHubList");
  if (!list) return;
  const query = document.getElementById("routeHubSearch").value.trim().toLocaleLowerCase();
  const area = document.getElementById("routeHubArea").value;
  const favorites = routeFavorites();
  let routes = [...sharedRoutesData];
  if (routeHubFilter === "favorite") routes = routes.filter(route => favorites.includes(route.id));
  if (routeHubFilter === "area" && area) routes = routes.filter(route => String(route.theme || "").includes(area));
  if (query) routes = routes.filter(route => [route.title, route.theme, route.desc, route.author, ...parseArray(route.spots).map(spot => spot.name)].some(value => String(value || "").toLocaleLowerCase().includes(query)));
  list.replaceChildren();
  if (!routes.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state route-hub-empty";
    empty.textContent = routeHubFilter === "favorite" ? "お気に入りのルートはまだありません。星を押して保存できます。" : "条件に合うルートはまだありません。最初のルートを投稿してみましょう。";
    list.append(empty);
    return;
  }
  routes.forEach(route => {
    const spots = parseArray(route.spots);
    const card = document.createElement("article");
    card.className = "route-hub-card";
    card.tabIndex = 0;
    const isFavorite = favorites.includes(route.id);
    card.innerHTML = `<div class="route-card-top"><span class="route-card-area"><i class="fa-solid fa-location-dot"></i> ${routeText(route.theme || "岡山県")}</span><button type="button" class="route-favorite-btn ${isFavorite ? "active" : ""}" aria-label="お気に入り${isFavorite ? "から削除" : "に追加"}" aria-pressed="${isFavorite}"><i class="${isFavorite ? "fa-solid" : "fa-regular"} fa-star"></i></button></div><h3>${routeText(route.title)}</h3><p>${routeText(route.desc || "岡山をめぐるおすすめルート")}</p><div class="route-card-path">${spots.slice(0, 4).map((spot, index) => `<span>${routeText(spot.name || "スポット")}</span>${index < Math.min(spots.length, 4) - 1 ? '<i class="fa-solid fa-arrow-right"></i>' : ""}`).join("")}</div><div class="route-card-footer"><span><i class="fa-regular fa-user"></i> ${routeText(route.author || "匿名")}</span><span>${spots.length} スポット <i class="fa-solid fa-chevron-right"></i></span></div>`;
    card.addEventListener("click", () => openRouteDetail(route));
    card.addEventListener("keydown", event => { if (event.target === card && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openRouteDetail(route); } });
    card.querySelector(".route-favorite-btn").addEventListener("click", event => {
      event.stopPropagation();
      const next = new Set(routeFavorites());
      if (next.has(route.id)) next.delete(route.id); else next.add(route.id);
      try { localStorage.setItem("okatri_route_favorites", JSON.stringify([...next])); } catch (_) {}
      renderRouteHub();
    });
    list.append(card);
  });
}

function renderNewRouteStops() {
  const container = document.getElementById("newRouteStops");
  container.replaceChildren();
  newRouteStops.forEach((spot, index) => {
    const row = document.createElement("div");
    row.className = "new-route-stop";
    row.innerHTML = `<span class="new-route-stop-number">${index + 1}</span><span class="new-route-stop-name">${routeText(spot.name)}</span><div class="new-route-stop-controls"><button type="button" data-move="up" aria-label="${index + 1}番目のスポットを上へ" ${index === 0 ? "disabled" : ""}><i class="fa-solid fa-arrow-up"></i></button><button type="button" data-move="down" aria-label="${index + 1}番目のスポットを下へ" ${index === newRouteStops.length - 1 ? "disabled" : ""}><i class="fa-solid fa-arrow-down"></i></button><button type="button" data-move="remove" aria-label="${index + 1}番目のスポットを削除"><i class="fa-regular fa-trash-can"></i></button></div>`;
    row.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
      if (button.dataset.move === "remove") newRouteStops.splice(index, 1);
      if (button.dataset.move === "up") [newRouteStops[index - 1], newRouteStops[index]] = [newRouteStops[index], newRouteStops[index - 1]];
      if (button.dataset.move === "down") [newRouteStops[index + 1], newRouteStops[index]] = [newRouteStops[index], newRouteStops[index + 1]];
      renderNewRouteStops();
    }));
    container.append(row);
  });
}

function openNewRoute() {
  if (!currentUser) { alert("ルートを投稿するにはログインが必要です"); return; }
  newRouteStops = [];
  document.getElementById("newRouteForm").reset();
  document.getElementById("newRouteError").textContent = "";
  renderNewRouteStops();
  const suggestions = document.getElementById("newRouteSpotSuggestions");
  suggestions.replaceChildren();
  [...new Set(postsData.map(post => post.title).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")).forEach(name => {
    const option = document.createElement("option"); option.value = name; suggestions.append(option);
  });
  document.getElementById("newRouteModal").classList.add("show");
  document.getElementById("newRouteTitle").focus();
}

function routeMapUrl(stops, transport) {
  const names = stops.map(spot => spot.name);
  const params = new URLSearchParams({ api: "1", origin: names[0], destination: names[names.length - 1], travelmode: transport === "車" ? "driving" : transport === "自転車" ? "bicycling" : transport === "電車・バス" ? "transit" : "walking" });
  if (names.length > 2) params.set("waypoints", names.slice(1, -1).join("|"));
  return `https://www.google.com/maps/dir/?${params}`;
}

document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("newRouteModal");
  document.getElementById("openNewRouteBtn")?.addEventListener("click", openNewRoute);
  document.getElementById("closeNewRouteBtn")?.addEventListener("click", () => modal.classList.remove("show"));
  modal?.addEventListener("click", event => { if (event.target === modal) modal.classList.remove("show"); });
  document.getElementById("openRoutePlannerBtn")?.addEventListener("click", () => document.querySelector('[data-tab="tabRoutes"]')?.click());
  document.getElementById("routeHubSearch")?.addEventListener("input", renderRouteHub);
  document.getElementById("routeHubArea")?.addEventListener("change", renderRouteHub);
  document.querySelectorAll("[data-route-filter]").forEach(button => button.addEventListener("click", () => {
    routeHubFilter = button.dataset.routeFilter;
    document.querySelectorAll("[data-route-filter]").forEach(item => item.classList.toggle("active", item === button));
    document.getElementById("routeHubArea").hidden = routeHubFilter !== "area";
    renderRouteHub();
  }));
  const addSpot = () => {
    const input = document.getElementById("newRouteSpotInput");
    const name = input.value.trim();
    if (!name) return;
    if (newRouteStops.length >= 12) { document.getElementById("newRouteError").textContent = "スポットは12か所まで追加できます。"; return; }
    newRouteStops.push({ name });
    input.value = "";
    document.getElementById("newRouteError").textContent = "";
    renderNewRouteStops();
    input.focus();
  };
  document.getElementById("addNewRouteSpotBtn")?.addEventListener("click", addSpot);
  document.getElementById("newRouteSpotInput")?.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); addSpot(); } });
  document.getElementById("newRouteForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const error = document.getElementById("newRouteError");
    if (newRouteStops.length < 2) { error.textContent = "立ち寄るスポットを2か所以上追加してください。"; return; }
    if (!currentUser || !db) { error.textContent = "投稿するにはログインと通信が必要です。"; return; }
    const button = document.getElementById("submitNewRouteBtn");
    button.disabled = true; button.textContent = "投稿中..."; error.textContent = "";
    const title = document.getElementById("newRouteTitle").value.trim();
    const area = document.getElementById("newRouteArea").value;
    const transport = document.getElementById("newRouteTransport").value;
    const route = { id: generateUniqueId("route"), title, theme: area || "岡山県", desc: document.getElementById("newRouteDesc").value.trim(), spots: newRouteStops.map(spot => ({ name: spot.name, desc: `移動手段: ${transport}` })), map_url: routeMapUrl(newRouteStops, transport), author: currentUser.nickname || currentUser.userId, user_id: currentUser.userId };
    try {
      const { error: dbError } = await db.from("shared_routes").insert([route]);
      if (dbError) throw dbError;
      sharedRoutesData.unshift(route);
      modal.classList.remove("show");
      routeHubFilter = "all";
      document.querySelectorAll("[data-route-filter]").forEach(item => item.classList.toggle("active", item.dataset.routeFilter === "all"));
      document.getElementById("routeHubArea").hidden = true;
      document.getElementById("routeHubSearch").value = "";
      renderRouteHub();
      renderDiscoverRoutes();
      openRouteDetail(route);
    } catch (failure) {
      error.textContent = "ルートを投稿できませんでした。通信状態を確認してもう一度お試しください。";
      console.error("Route publish failed", failure);
    } finally { button.disabled = false; button.textContent = "ルートを投稿する"; }
  });
  document.getElementById("feedSearchBtn")?.addEventListener("click", () => {
    document.querySelector('[data-tab="tabAccounts"]')?.click();
    document.getElementById("discoverSearchInput")?.focus();
  });
});

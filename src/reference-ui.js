// Presentation follows the screenshots; municipal information is a separate page from the map.
const referenceCities = ["岡山市北区", "岡山市中区", "岡山市東区", "岡山市南区", "倉敷市", "津山市", "笠岡市", "井原市", "総社市", "高梁市", "新見市", "備前市", "瀬戸内市", "赤磐市", "真庭市", "美作市", "浅口市", "玉野市"];
const referenceTowns = ["和気町", "早島町", "里庄町", "矢掛町", "新庄村", "鏡野町", "奈義町", "勝央町", "西粟倉村", "久米南町", "美咲町", "吉備中央町"];
let referenceMunicipalityCallback = null;
let referenceRegionCity = "総社市";
let referenceRegionRequest = 0;
const referenceRegionCache = new Map();
function referenceCityColor(city) {
  if (city.startsWith("岡山市")) return "#138fcb";
  if (["倉敷市", "津山市"].includes(city)) return "#333";
  if (["笠岡市", "井原市", "総社市", "高梁市", "新見市"].includes(city)) return "#008234";
  if (["備前市", "瀬戸内市", "赤磐市"].includes(city)) return "#504da8";
  if (["真庭市", "美作市", "浅口市", "玉野市"].includes(city)) return "#00955d";
  return "#555";
}
function renderMunicipalityGrid(towns = false) {
  const grid = document.getElementById("municipalityGrid"); grid.replaceChildren();
  document.getElementById("municipalityTitle").textContent = towns ? "町・村" : "市区町村選択";
  document.getElementById("municipalityBackBtn").hidden = !towns;
  [...(towns ? referenceTowns : referenceCities), ...(towns ? [] : ["町・村"])].forEach(city => {
    const button = document.createElement("button"); button.type = "button"; button.textContent = city; button.style.setProperty("--city-color", referenceCityColor(city));
    button.addEventListener("click", () => {
      if (city === "町・村") { renderMunicipalityGrid(true); return; }
      document.getElementById("municipalityModal").classList.remove("show");
      referenceMunicipalityCallback?.(city);
    }); grid.append(button);
  });
}
function openMunicipalityPicker(callback) {
  referenceMunicipalityCallback = callback; renderMunicipalityGrid(); document.getElementById("municipalityModal").classList.add("show");
}
async function renderRegionPage() {
  const token = ++referenceRegionRequest, city = referenceRegionCity, content = document.getElementById("regionContent");
  document.getElementById("regionCityLabel").textContent = city;
  const matches = postsData.filter(post => String(post.area || "").includes(city));
  const spots = [...knownTouristSpots, ...osmTouristSpots].filter(spot => String(spot.area || spot.address || "").includes(city));
  const localPhoto = matches.find(post => post.image_url || parseArray(post.images).length);
  const fallbackPhoto = localPhoto?.image_url || parseArray(localPhoto?.images)[0];
  content.innerHTML = `<div class="region-image-empty"><i class="fa-regular fa-image"></i><span>${routeText(city)}の地域情報を読み込み中...</span></div>`;
  let article = referenceRegionCache.get(city);
  if (!article) {
    try {
      const title = city.startsWith("岡山市") ? `${city.replace("岡山市", "")} (岡山市)` : city === "新庄村" ? "新庄村 (岡山県)" : city;
      const query = new URLSearchParams({ origin: "*", action: "query", format: "json", prop: "extracts|pageimages", exintro: "1", explaintext: "1", piprop: "thumbnail", pithumbsize: "1000", titles: title });
      const response = await fetch(`https://ja.wikipedia.org/w/api.php?${query}`, { signal: AbortSignal.timeout(8000) });
      if (response.ok) { const data = await response.json(); const page = Object.values(data.query?.pages || {})[0]; if (page && page.extract && !page.missing) { article = { extract: page.extract.slice(0, 1100), image: page.thumbnail?.source || "", title: page.title }; referenceRegionCache.set(city, article); } }
    } catch (_) { /* Local catalog remains available when external information is unavailable. */ }
  }
  if (token !== referenceRegionRequest) return;
  const photo = article?.image || fallbackPhoto;
  const image = photo && /^https:\/\//.test(photo) ? `<img class="region-hero" src="${routeText(photo)}" alt="${routeText(city)}の風景">` : `<div class="region-image-empty"><i class="fa-regular fa-map"></i><span>${routeText(city)}</span></div>`;
  const intro = article?.extract || `${city}のスポットを紹介します。オカトリには、この地域の観光地やお出かけ先が${spots.length}か所登録されています。${spots.length ? `登録スポットには、${[...new Set(spots.map(spot => spot.name))].slice(0, 8).join("、")}などがあります。` : "フィードからこの地域の新しいスポットを投稿できます。"}`;
  content.innerHTML = image + intro.split(/\n+/).filter(Boolean).map(text => `<p>${routeText(text)}</p>`).join("") + (article ? `<p class="region-source"><a href="https://ja.wikipedia.org/wiki/${encodeURIComponent(article.title)}" target="_blank" rel="noopener noreferrer">地域情報・画像の出典：Wikipedia（各ライセンスは出典ページ）</a></p>` : "");
}
function syncReferenceNavigation(tabId) {
  if (tabId === "tabRegion") renderRegionPage();
  if (tabId === "tabRouteHub") updateRouteHubHeader();
  if (tabId === "tabProfile") document.getElementById("pageTitle").textContent = "マイプロフィール";
  if (tabId === "tabNotifications") document.getElementById("pageTitle").textContent = "お知らせ";
}
function decorateReferencePostDetail(item) {
  const content = document.getElementById("detailContent");
  document.querySelector("#detailModal .detail-nav-title").textContent = item.title || "投稿詳細";
  const photo = content.firstElementChild;
  const tags = content.querySelector(".tag-badge")?.parentElement || document.createElement("div");
  tags.className = "reference-detail-tags";
  const row = document.createElement("div"); row.className = "reference-detail-actions";
  const actions = document.createElement("div"); actions.className = "reference-detail-action-buttons";
  ["sharePostPlaneBtn", "detailBmBtn", "detailLikeBtn"].forEach(id => { const button = content.querySelector(`#${id}`); if (button) actions.append(button); });
  row.append(tags, actions);
  const author = content.querySelector("#detailUserBtn") || document.createElement("button");
  author.id = "detailUserBtn"; author.type = "button"; author.className = "reference-detail-author"; author.textContent = item.nickname || "匿名";
  author.removeAttribute("style");
  const description = content.querySelector("p");
  const meta = document.createElement("div"); meta.className = "reference-detail-meta";
  meta.innerHTML = `<strong>住所</strong><span>${routeText(item.address || item.area || "岡山県")}</span><hr><strong>投稿者</strong><span>${routeText(item.nickname || "匿名")}</span><strong>投稿日時</strong><span>${routeText(item.date || "")}</span>`;
  const extras = document.createElement("details"); extras.className = "reference-detail-extras";
  const summary = document.createElement("summary"); summary.textContent = "詳細・その他の操作"; extras.append(summary);
  ["openCommentsSheetBtn", "detailCommentCount", "detailLikeCountBtn", "setStartSpotBtn", "adminPickupBtn", "openEditPostBtn", "deletePostBtn", "reportPostBtn", "saveTravelMemoryBtn"].forEach(id => { const control = content.querySelector(`#${id}`); if (control) extras.append(control); });
  const external = content.querySelector("a[target]"); if (external) extras.append(external);
  const map = content.querySelector("iframe"); if (map) extras.append(map);
  content.replaceChildren(photo, row, author, ...(description ? [description] : []), meta, extras);
}
function renderReferenceRouteDetail(route) {
  const entries = parseArray(route.spots), places = entries.filter(spot => spot.kind !== "transport");
  const content = document.getElementById("routeDetailContent");
  const mapUrl = /^https:\/\/(www\.)?google\.com\/maps\//.test(route.map_url || route.mapUrl || "") ? (route.map_url || route.mapUrl) : "";
  content.innerHTML = `<div class="reference-route-author">by ${routeText(route.author || "匿名")}</div><div class="reference-route-description">${routeText(route.desc || route.theme || "")}</div><div class="reference-route-spots"><strong>地域</strong>${routeText(route.theme || "岡山県")}<br><strong>主な訪問地</strong>${routeText(places.map(spot => spot.name).join("・"))}</div><ul class="reference-route-timeline">${entries.map((spot, index) => spot.kind === "transport" ? `<li><small></small><span class="route-transport-row"><i class="fa-solid fa-${transportIcon(spot.transport)}"></i>${routeText(spot.name)}</span></li>` : `<li><small>${index === 0 ? "出発" : "到着"}</small><span>${spot.time ? `${routeText(spot.time)} ` : ""}${routeText(spot.name)}${spot.desc ? `<br><small>${routeText(spot.desc)}</small>` : ""}</span></li>`).join("")}</ul>${mapUrl ? `<a href="${routeText(mapUrl)}" target="_blank" rel="noopener noreferrer" class="btn-secondary reference-route-map-link">Googleマップでルートを見る</a>` : ""}${currentUser?.userId === route.user_id ? '<button type="button" id="deleteRouteBtn" class="btn-danger reference-route-delete">このルートを削除する</button>' : ""}`;
  document.querySelector("#routeDetailModal .detail-nav-title").textContent = route.title || "ルート詳細";
  document.getElementById("deleteRouteBtn")?.addEventListener("click", async () => {
    if (!confirm("この共有ルートを削除しますか？")) return;
    try { if (db) { const { error } = await db.from("shared_routes").delete().eq("id", route.id); if (error) throw error; } sharedRoutesData = sharedRoutesData.filter(item => item.id !== route.id); renderRouteHub(); renderDiscoverRoutes(); document.getElementById("routeDetailModal").classList.remove("show"); }
    catch (_) { alert("削除できませんでした。通信状態を確認してください。"); }
  });
}
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("referenceCameraBtn").addEventListener("click", () => window.OkCamera.open());
  document.querySelectorAll("[data-reference-settings]").forEach(button => button.addEventListener("click", () => { openSettingsPage(); showSettingsPanel(button.dataset.referenceSettings); }));
  document.getElementById("openDrawerBtn").addEventListener("click", () => {
    document.getElementById("referenceDrawerName").textContent = currentUser?.nickname || "マイプロフィール";
    document.getElementById("referenceDrawerAvatar").innerHTML = currentUser?.avatar ? `<img src="${routeText(currentUser.avatar)}" alt="">` : '<i class="fa-regular fa-user"></i>';
  });
  document.getElementById("openRegionCityBtn").addEventListener("click", () => openMunicipalityPicker(city => { referenceRegionCity = city; renderRegionPage(); }));
  document.getElementById("closeMunicipalityBtn").addEventListener("click", () => document.getElementById("municipalityModal").classList.remove("show"));
  document.getElementById("municipalityBackBtn").addEventListener("click", () => renderMunicipalityGrid());
  document.getElementById("moreSearchBtn").addEventListener("click", () => { document.querySelector('[data-tab="tabAccounts"]')?.click(); document.getElementById("discoverSearchInput").focus(); });
  document.getElementById("openPostCityBtn").addEventListener("click", () => openMunicipalityPicker(city => {
    const select = document.getElementById("postArea"); select.value = city; select.dispatchEvent(new Event("change", { bubbles: true })); document.getElementById("postCityLabel").textContent = city;
  }));
  document.getElementById("postArea").addEventListener("change", event => { document.getElementById("postCityLabel").textContent = event.target.value || "選択"; });
  new MutationObserver(() => { const area = document.getElementById("postArea").value; document.getElementById("postCityLabel").textContent = area || "選択"; }).observe(document.getElementById("spotCatalogHint"), { childList: true, subtree: true });
  const storyLabel = document.querySelector('#postModal .form-group:has(#postDescription) > label'); if (storyLabel) storyLabel.textContent = "任意";
  document.getElementById("postForm").addEventListener("reset", () => { document.getElementById("postCityLabel").textContent = "選択"; });
  document.querySelector(".mobile-header-top").append(document.getElementById("routeHubArea"));
});

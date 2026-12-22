// OKATRI camera: local photo editing with no external image service.
(() => {
  const filters = [
    ["natural", "そのまま", ""],
    ["sunny", "岡山晴れ", "saturate(1.25) contrast(1.06) brightness(1.06)"],
    ["warm", "ぬくもり", "sepia(.16) saturate(1.15) brightness(1.04)"],
    ["sunset", "夕景", "sepia(.32) saturate(1.3) contrast(1.1)"],
    ["film", "フィルム", "sepia(.2) contrast(1.18) saturate(.82)"],
    ["retro", "レトロ", "sepia(.45) contrast(.93) brightness(1.08)"],
    ["cinema", "シネマ", "contrast(1.23) saturate(.78) brightness(.94)"],
    ["mono", "モノクロ", "grayscale(1) contrast(1.12)"],
    ["soft", "淡色", "contrast(.88) saturate(.84) brightness(1.12)"],
    ["green", "深緑", "hue-rotate(12deg) saturate(1.18) contrast(1.08)"],
    ["night", "夜景", "contrast(1.28) saturate(1.12) brightness(.86)"]
  ];
  let stream = null;
  let facing = "environment";
  let source = "";
  let selectedSpot = null;
  let selectedFilter = "natural";
  let selectedCard = "none";
  let editingIndex = -1;
  let previewSource = null;
  let previousOverflow = "";
  let overlayActive = false;
  let cameraRequest = 0;
  let flashOn = false;
  let capturing = false;
  const el = id => document.getElementById(id);

  function cameraTrack() { return stream?.getVideoTracks()[0] || null; }
  function cameraCapabilities() {
    try { return cameraTrack()?.getCapabilities?.() || {}; } catch (_) { return {}; }
  }
  function updateFlashButton() {
    const button = el("okCameraFlash");
    const available = facing === "user" || cameraCapabilities().torch === true;
    button.disabled = !stream || !available;
    if (!available) flashOn = false;
    button.setAttribute("aria-pressed", String(flashOn));
    button.setAttribute("aria-label", !available ? "このカメラはフラッシュ非対応" : flashOn ? "フラッシュをオフにする" : "フラッシュをオンにする");
    button.title = button.getAttribute("aria-label");
    button.innerHTML = `<i class="fa-solid fa-bolt" aria-hidden="true"></i>`;
  }

  function stopStream() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    const video = el("okCameraVideo");
    if (video) video.srcObject = null;
    updateFlashButton();
  }
  function closeCamera() {
    cameraRequest++;
    stopStream();
    el("okCamera").hidden = true;
    if (el("okPhotoEditor").hidden) { document.body.style.overflow = previousOverflow; overlayActive = false; }
  }
  async function startStream() {
    const request = ++cameraRequest;
    stopStream();
    const errorMessage = el("okCameraError");
    errorMessage.hidden = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      errorMessage.textContent = "カメラを開けません。端末のカメラ設定を確認するか、アルバムから選んでください。";
      errorMessage.hidden = false;
      return;
    }
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1600 }, height: { ideal: 1200 } } });
      if (request !== cameraRequest || el("okCamera").hidden) { next.getTracks().forEach(track => track.stop()); return; }
      stream = next;
      const video = el("okCameraVideo");
      video.srcObject = stream;
      el("okCamera").querySelector(".ok-camera-view").classList.toggle("mirror", facing === "user");
      await video.play();
      updateFlashButton();
    } catch (error) {
      console.warn("アプリ内カメラを開けませんでした", error);
      stopStream();
      errorMessage.textContent = "カメラを開けません。端末のカメラ設定を確認するか、アルバムから選んでください。";
      errorMessage.hidden = false;
    }
  }
  function renderNearby(lat, lng) {
    const box = el("okCameraSpots");
    box.replaceChildren();
    const candidates = [...knownTouristSpots, ...osmTouristSpots];
    [...postsData, ...pickupsData].forEach(post => {
      if (post.title && post.lat && post.lng) candidates.push({ name: post.title, area: post.area, address: post.address, lat: Number(post.lat), lng: Number(post.lng) });
    });
    const unique = new Set();
    const nearby = candidates.map(spot => ({ ...spot, distance: calculateDistance(lat, lng, Number(spot.lat), Number(spot.lng)) }))
      .filter(spot => Number.isFinite(spot.distance) && spot.distance <= 300)
      .sort((a, b) => a.distance - b.distance)
      .filter(spot => { const key = `${normalizeSpotName(spot.name)}:${Number(spot.lat).toFixed(3)}:${Number(spot.lng).toFixed(3)}`; if (unique.has(key)) return false; unique.add(key); return true; })
      .slice(0, 8);
    nearby.forEach(spot => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${spot.name} · ${spot.distance < 1000 ? `${Math.round(spot.distance)}m` : `${(spot.distance / 1000).toFixed(1)}km`}`;
      button.onclick = async () => {
        selectedSpot = spot;
        selectedTouristSpot = spot;
        registeringNewSpot = false;
        window.syncPostLocationFields?.();
        el("postTitle").value = spot.name;
        el("postSpotSuggestions").replaceChildren();
        el("registerNewSpotBtn").hidden = true;
        el("spotCatalogHint").textContent = "所在地を確認しています…";
        box.querySelectorAll("button").forEach(item => item.classList.remove("selected"));
        button.classList.add("selected");
        const resolved = await resolveCatalogSpotLocation(spot);
        if (selectedTouristSpot !== spot) return;
        selectedTouristSpot = resolved;
        selectedSpot = resolved;
        el("postArea").value = resolved.area || "";
        el("postAddress").value = resolved.address || "";
        el("postAddress").required = false;
        el("spotCatalogHint").textContent = resolved.area ? "近くのスポットを設定しました。" : "スポットのエリアを選んでください。";
      };
      box.append(button);
    });
    el("postNearbySpots").hidden = nearby.length === 0;
    el("okCameraGeoStatus").textContent = nearby.length ? "場所を選ぶと投稿に反映" : "";
  }
  function requestNearby() {
    el("postNearbySpots").hidden = true;
    el("okCameraSpots").replaceChildren();
    const geo = appGeolocation();
    if (!geo) { el("okCameraGeoStatus").textContent = "位置情報を利用できません"; return; }
    geo.getCurrentPosition(position => {
      currentLatitude = position.coords.latitude;
      currentLongitude = position.coords.longitude;
      const formStatus = el("geoStatus");
      if (formStatus) formStatus.textContent = "撮影位置を取得しました。スポット候補を選んでください。";
      renderNearby(currentLatitude, currentLongitude);
    }, () => {
      el("okCameraGeoStatus").textContent = "位置情報を許可すると候補を表示します";
      const formStatus = el("geoStatus");
      if (formStatus) formStatus.textContent = "撮影位置は未取得です。スポット名を選んでください。";
    }, { enableHighAccuracy: true, timeout: 8000 });
  }
  function open(preserveSpot = false) {
    if (!preserveSpot) selectedSpot = null;
    if (!overlayActive) { previousOverflow = document.body.style.overflow; overlayActive = true; }
    el("okCamera").hidden = false;
    el("okPhotoEditor").hidden = true;
    document.body.style.overflow = "hidden";
    el("okCameraGeoStatus").textContent = "位置を確認しています…";
    el("okCameraSpots").replaceChildren();
    startStream();
  }
  async function capture() {
    const video = el("okCameraVideo");
    if (capturing) return;
    if (!stream || !video.videoWidth) { el("okCameraError").textContent = "カメラを開けません。アルバムから選んでください。"; el("okCameraError").hidden = false; return; }
    capturing = true;
    const track = cameraTrack();
    const useTorch = flashOn && facing !== "user" && cameraCapabilities().torch === true;
    try {
      if (useTorch) {
        await track.applyConstraints({ advanced: [{ torch: true }] });
        await new Promise(resolve => setTimeout(resolve, 180));
      } else if (flashOn && facing === "user") {
        el("okCameraScreenFlash").classList.add("active");
        await new Promise(resolve => setTimeout(resolve, 160));
      }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (facing === "user") { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    isFromLiveCamera = true;
    openEditor(canvas.toDataURL("image/webp", .85));
    } catch (error) {
      console.warn("フラッシュ撮影に失敗しました", error);
      el("okCameraError").textContent = "撮影できませんでした。フラッシュをオフにしてお試しください。";
      el("okCameraError").hidden = false;
    } finally {
      if (useTorch && track?.readyState === "live") track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
      el("okCameraScreenFlash").classList.remove("active");
      capturing = false;
    }
  }
  async function focusAt(event) {
    if (!stream || !el("okCameraVideo").videoWidth) return;
    const view = el("okCameraView");
    const rect = view.getBoundingClientRect();
    const px = event.clientX - rect.left, py = event.clientY - rect.top;
    const ring = el("okCameraFocusRing");
    ring.style.left = `${px}px`; ring.style.top = `${py}px`;
    ring.classList.remove("active");
    void ring.offsetWidth;
    ring.classList.add("active");
    const caps = cameraCapabilities();
    const video = el("okCameraVideo");
    const scale = Math.max(rect.width / video.videoWidth, rect.height / video.videoHeight);
    const cropX = (video.videoWidth * scale - rect.width) / 2;
    const cropY = (video.videoHeight * scale - rect.height) / 2;
    let x = Math.max(0, Math.min(video.videoWidth, (px + cropX) / scale));
    const y = Math.max(0, Math.min(video.videoHeight, (py + cropY) / scale));
    if (facing === "user") x = video.videoWidth - x;
    const options = {};
    if (caps.pointsOfInterest) options.pointsOfInterest = [{ x: Math.round(x), y: Math.round(y) }];
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes("single-shot")) options.focusMode = "single-shot";
    else if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) options.focusMode = "continuous";
    if (Object.keys(options).length) {
      try { await cameraTrack().applyConstraints({ advanced: [options] }); } catch (error) { console.warn("ピント指定に対応していません", error); }
    }
  }
  function filterCss() {
    const preset = filters.find(item => item[0] === selectedFilter)?.[2] || "";
    return `${preset} brightness(${Number(el("okEditBrightness").value) / 100}) contrast(${Number(el("okEditContrast").value) / 100}) saturate(${Number(el("okEditSaturation").value) / 100})`.trim();
  }
  function showEditorTab(name) {
    el("okPhotoEditor").querySelectorAll("[data-editor-tab]").forEach(button => {
      const active = button.dataset.editorTab === name;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    el("okPhotoEditor").querySelectorAll("[data-editor-panel]").forEach(panel => { panel.hidden = panel.dataset.editorPanel !== name; });
  }
  function updatePreview() {
    if (previewSource?.complete && previewSource.naturalWidth) {
      const canvas = el("okEditorCanvas");
      const scale = Math.min(1, 720 / Math.max(previewSource.width, previewSource.height));
      canvas.width = Math.round(previewSource.width * scale);
      canvas.height = Math.round(previewSource.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.filter = filterCss();
      ctx.drawImage(previewSource, 0, 0, canvas.width, canvas.height);
      ctx.filter = "none";
      renderCard(ctx, canvas.width, canvas.height);
    }
    el("okEditorSpotLabel").textContent = selectedSpot ? `選択中: ${selectedSpot.name}` : "スポット名は投稿画面で選べます";
  }
  function openEditor(dataUrl, index = -1) {
    editingIndex = index;
    if (!overlayActive) { previousOverflow = document.body.style.overflow; overlayActive = true; }
    source = dataUrl;
    selectedFilter = "natural";
    selectedCard = "none";
    for (const id of ["okEditBrightness", "okEditContrast", "okEditSaturation"]) el(id).value = 100;
    previewSource = new Image();
    previewSource.onload = updatePreview;
    previewSource.src = source;
    el("okCamera").hidden = true;
    stopStream();
    el("okPhotoEditor").hidden = false;
    document.body.style.overflow = "hidden";
    el("okFilterList").querySelectorAll("button").forEach(button => button.classList.toggle("active", button.dataset.filter === selectedFilter));
    el("okFilterList").querySelectorAll(".ok-filter-thumb").forEach(thumb => { thumb.style.backgroundImage = `url(${source})`; });
    el("okPhotoEditor").querySelectorAll("[data-ok-card]").forEach(button => button.classList.toggle("active", button.dataset.okCard === selectedCard));
    showEditorTab("filters");
    updatePreview();
  }
  function renderCard(ctx, width, height) {
    if (selectedCard === "none") return;
    const title = selectedSpot?.name || "OKAYAMA TRAVEL";
    const date = new Date().toLocaleDateString("ja-JP");
    ctx.save();
    if (selectedCard === "postcard") {
      const bar = Math.max(72, height * .16);
      ctx.fillStyle = "rgba(249, 242, 225, .94)";
      ctx.fillRect(0, height - bar, width, bar);
      ctx.fillStyle = "#49392d";
      ctx.font = `bold ${Math.max(18, width * .04)}px serif`;
      ctx.fillText(title, width * .05, height - bar * .5, width * .9);
      ctx.font = `${Math.max(12, width * .021)}px sans-serif`;
      ctx.fillText(`OKATRI  ·  ${date}`, width * .05, height - bar * .18, width * .9);
    } else {
      const x = width * .05, y = height * .84, w = width * .7, h = Math.max(70, height * .12);
      ctx.fillStyle = "rgba(18, 24, 32, .82)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.max(16, width * .033)}px sans-serif`;
      ctx.fillText(title, x + 20, y + h * .48, w - 40);
      ctx.font = `${Math.max(11, width * .019)}px sans-serif`;
      ctx.fillText(`OKATRI  ·  ${date}`, x + 20, y + h * .76, w - 40);
    }
    ctx.restore();
  }
  async function finish() {
    if (!source) return;
    const done = el("okEditorDone");
    done.disabled = true;
    done.textContent = "仕上げ中…";
    try {
      const img = new Image();
      img.src = source;
      await img.decode();
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.filter = filterCss();
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.filter = "none";
      renderCard(ctx, canvas.width, canvas.height);
      let result = canvas.toDataURL("image/webp", .82);
      if (!result.startsWith("data:image/webp")) result = canvas.toDataURL("image/jpeg", .84);
      if (editingIndex >= 0) currentUploadedImagesBase64[editingIndex] = result;
      else currentUploadedImagesBase64 = [result];
      currentUploadedBase64 = currentUploadedImagesBase64[0];
      renderImagePreviews(currentUploadedImagesBase64);
      const slot = el("postTimeSlot");
      if (slot && editingIndex < 0) slot.value = getInitialTimeSlot();
      if (editingIndex < 0 && selectedSpot) {
        selectedTouristSpot = selectedSpot;
        registeringNewSpot = false;
        window.syncPostLocationFields?.();
        el("postTitle").value = selectedSpot.name;
        el("postSpotSuggestions").replaceChildren();
        el("registerNewSpotBtn").hidden = true;
        el("spotCatalogHint").textContent = "選択したスポットの所在地を確認しています…";
        const resolved = await resolveCatalogSpotLocation(selectedSpot);
        selectedTouristSpot = resolved;
        el("postArea").value = resolved.area || "";
        el("postAddress").value = resolved.address || "";
        el("postAddress").required = false;
        el("spotCatalogHint").textContent = resolved.area ? "撮影時に選んだスポットを設定しました。" : "スポットのエリアを選んでください。";
      }
      el("okPhotoEditor").hidden = true;
      document.body.style.overflow = previousOverflow;
      overlayActive = false;
      el("postModal").classList.add("show");
      el("postForm").scrollTop = 0;
      if (editingIndex < 0) requestNearby();
    } catch (error) {
      console.warn("写真の編集に失敗しました", error);
      alert("写真を仕上げられませんでした。もう一度お試しください。");
    } finally {
      done.disabled = false;
      done.innerHTML = '次へ <i class="fa-solid fa-arrow-right"></i>';
    }
  }
  function setup() {
    const list = el("okFilterList");
    el("okPhotoEditor").querySelectorAll("[data-editor-tab]").forEach(button => button.onclick = () => showEditorTab(button.dataset.editorTab));
    filters.forEach(([id, name, effect]) => {
      const button = document.createElement("button");
      button.type = "button"; button.dataset.filter = id;
      const thumb = document.createElement("span");
      thumb.className = "ok-filter-thumb";
      thumb.style.filter = effect || "none";
      const label = document.createElement("span");
      label.textContent = name;
      button.append(thumb, label);
      button.onclick = () => { selectedFilter = id; list.querySelectorAll("button").forEach(item => item.classList.toggle("active", item === button)); updatePreview(); };
      list.append(button);
    });
    for (const id of ["okEditBrightness", "okEditContrast", "okEditSaturation"]) el(id).addEventListener("input", updatePreview);
    el("okPhotoEditor").querySelectorAll("[data-ok-card]").forEach(button => button.onclick = () => {
      selectedCard = button.dataset.okCard;
      el("okPhotoEditor").querySelectorAll("[data-ok-card]").forEach(item => item.classList.toggle("active", item === button));
      updatePreview();
    });
    el("okEditorReset").onclick = () => {
      selectedFilter = "natural"; selectedCard = "none";
      for (const id of ["okEditBrightness", "okEditContrast", "okEditSaturation"]) el(id).value = 100;
      list.querySelectorAll("button").forEach(item => item.classList.toggle("active", item.dataset.filter === selectedFilter));
      el("okPhotoEditor").querySelectorAll("[data-ok-card]").forEach(item => item.classList.toggle("active", item.dataset.okCard === selectedCard));
      updatePreview();
    };
    el("okCameraClose").onclick = closeCamera;
    el("okCameraFlip").onclick = () => { flashOn = false; facing = facing === "environment" ? "user" : "environment"; startStream(); };
    el("okCameraFlash").onclick = () => { if (el("okCameraFlash").disabled) return; flashOn = !flashOn; updateFlashButton(); };
    el("okCameraView").onclick = focusAt;
    el("okCameraShutter").onclick = capture;
    el("okCameraAlbum").onclick = () => { el("okCameraAlbumInput").value = ""; el("okCameraAlbumInput").click(); };
    el("okCameraAlbumInput").onchange = event => {
      const file = event.target.files?.[0];
      if (!file) return;
      isFromLiveCamera = false;
      processImageFile(file, openEditor);
    };
    el("okEditorBack").onclick = () => {
      if (editingIndex >= 0) {
        el("okPhotoEditor").hidden = true;
        document.body.style.overflow = previousOverflow;
        overlayActive = false;
      } else open(true);
    };
    el("okEditorDone").onclick = finish;
  }
  function editExisting(index) {
    if (!currentUploadedImagesBase64[index]) return;
    selectedSpot = selectedTouristSpot;
    openEditor(currentUploadedImagesBase64[index], index);
  }
  function clearSelectedSpot() {
    selectedSpot = null;
    el("okCameraSpots").querySelectorAll("button").forEach(button => button.classList.remove("selected"));
  }
  window.OkCamera = { open, openEditor, editExisting, renderNearby, requestNearby, clearSelectedSpot, setup, close: closeCamera };
})();

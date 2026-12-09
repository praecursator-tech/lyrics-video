"use strict";

const LS_SONGS = "lyrics_video_songs";
const GIST_TOKEN_KEY = "lyrics_gist_token";
const GIST_ID_KEY = "lyrics_gist_id";
const GIST_FILENAME = "lyrics-video.json";
const GIST_DESCRIPTION = "Lyrics Video — mes lyrics-videos";

function loadSongs() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_SONGS));
    return Array.isArray(raw) ? raw : [];
  } catch (e) {
    return [];
  }
}

function saveSongsLocal(songs) {
  localStorage.setItem(LS_SONGS, JSON.stringify(songs));
}

function upsertSong(song) {
  const songs = loadSongs();
  const i = songs.findIndex(s => s.id === song.id);
  const now = new Date().toISOString();
  if (i >= 0) {
    song.createdAt = songs[i].createdAt || now;
    song.updatedAt = now;
    songs[i] = song;
  } else {
    song.createdAt = now;
    song.updatedAt = now;
    songs.unshift(song);
  }
  saveSongsLocal(songs);
  return song;
}

function deleteSongLocal(id) {
  saveSongsLocal(loadSongs().filter(s => s.id !== id));
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function $(id) {
  return document.getElementById(id);
}

function showScreen(id) {
  stopPreview();
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("hidden", s.id !== id));
}

function setMsg(id, text) {
  const el = $(id);
  if (el) el.textContent = text || "";
}

function cloudMsg(text) {
  setMsg("cloud-status", text);
}

function viewerMsg(text, cls) {
  const el = $("viewer-status");
  el.textContent = text || "";
  el.className = cls || "";
}

let currentSong = null;
let editorOrigin = "home";

function collectEditor() {
  currentSong.title = $("song-title").value.trim();
  return currentSong;
}

function editorIsValid(song) {
  return song.paragraphs.some(p => String(p.text || "").trim() && Number(p.duration) > 0);
}

function openEditor(song, origin) {
  currentSong = song || { id: newId(), title: "", paragraphs: [{ text: "", duration: 30 }] };
  editorOrigin = origin || "home";
  $("editor-heading").textContent = song ? "Modifier le lyrics-video" : "Nouveau lyrics-video";
  $("song-title").value = currentSong.title || "";
  setMsg("editor-msg", "");
  renderRows();
  showScreen("screen-editor");
}

function makeRow(p) {
  const row = document.createElement("div");
  row.className = "p-row";

  const ta = document.createElement("textarea");
  ta.className = "p-text";
  ta.placeholder = "Texte du paragraphe…";
  ta.rows = 3;
  ta.value = p.text || "";
  ta.addEventListener("input", () => { p.text = ta.value; });

  const controls = document.createElement("div");
  controls.className = "p-controls";

  const label = document.createElement("label");
  label.textContent = "Durée :";
  controls.appendChild(label);

  const dur = document.createElement("input");
  dur.type = "number";
  dur.className = "p-duration";
  dur.min = "1";
  dur.step = "1";
  dur.value = p.duration;
  dur.addEventListener("input", () => {
    p.duration = Number(dur.value) || 0;
    updateTotal();
  });
  controls.appendChild(dur);

  const unit = document.createElement("span");
  unit.textContent = "secondes";
  unit.className = "p-unit";
  controls.appendChild(unit);

  const del = document.createElement("button");
  del.className = "p-delete danger";
  del.textContent = "✕";
  del.title = "Supprimer ce paragraphe";
  del.addEventListener("click", () => {
    if (currentSong.paragraphs.length > 1) {
      currentSong.paragraphs.splice(currentSong.paragraphs.indexOf(p), 1);
    } else {
      p.text = "";
      ta.value = "";
    }
    renderRows();
  });
  controls.appendChild(del);

  row.appendChild(ta);
  row.appendChild(controls);
  return row;
}

function renderRows() {
  const wrap = $("paragraph-rows");
  wrap.innerHTML = "";
  currentSong.paragraphs.forEach(p => wrap.appendChild(makeRow(p)));
  updateTotal();
}

function updateTotal() {
  const total = totalDuration(currentSong);
  $("editor-total").textContent =
    currentSong.paragraphs.length + " paragraphe(s) — durée totale : " + formatDuration(total);
}

function renderLibrary() {
  const list = $("library-list");
  list.innerHTML = "";
  const songs = loadSongs();
  $("library-empty").classList.toggle("hidden", songs.length > 0);

  for (const song of songs) {
    const li = document.createElement("li");

    const name = document.createElement("div");
    name.className = "song-name";
    name.textContent = song.title || "Sans titre";
    li.appendChild(name);

    const meta = document.createElement("div");
    meta.className = "song-meta";
    const date = song.updatedAt ? new Date(song.updatedAt).toLocaleDateString("fr-FR") : "";
    meta.textContent = song.paragraphs.length + " paragraphe(s) · " +
      formatDuration(totalDuration(song)) +
      (date ? " · modifié le " + date : "");
    li.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "song-actions";

    const edit = document.createElement("button");
    edit.textContent = "✎ Modifier";
    edit.addEventListener("click", () => openEditor(JSON.parse(JSON.stringify(song)), "library"));
    actions.appendChild(edit);

    const view = document.createElement("button");
    view.textContent = "▶ Visualiser";
    view.addEventListener("click", () => openViewer(JSON.parse(JSON.stringify(song)), "library"));
    actions.appendChild(view);

    const del = document.createElement("button");
    del.className = "danger";
    del.textContent = "Supprimer";
    del.addEventListener("click", () => {
      if (confirm('Supprimer « ' + (song.title || "Sans titre") + ' » ? Cette action est définitive (localement).')) {
        deleteSongLocal(song.id);
        renderLibrary();
      }
    });
    actions.appendChild(del);

    li.appendChild(actions);
    list.appendChild(li);
  }
}

let previewSong = null;
let previewRAF = null;
let previewStart = null;

function stopPreview() {
  if (previewRAF) {
    cancelAnimationFrame(previewRAF);
    previewRAF = null;
  }
  previewStart = null;
  const play = $("btn-play");
  const stop = $("btn-stop");
  if (play && stop) {
    play.classList.remove("hidden");
    stop.classList.add("hidden");
  }
}

function openViewer(song, origin) {
  if (!editorIsValid(song)) {
    alert("Ajoute au moins un paragraphe avec du texte et une durée avant de visualiser.");
    return;
  }
  if (origin) editorOrigin = origin;
  previewSong = song;
  $("viewer-song-title").textContent = song.title || "Sans titre";
  viewerMsg("");
  $("export-progress-wrap").classList.add("hidden");
  $("export-progress").value = 0;
  setMsg("export-percent", "0 %");
  $("btn-export").disabled = false;
  stopPreview();
  const canvas = $("video-canvas");
  drawFrame(canvas.getContext("2d"), canvas.width, canvas.height, buildTimeline(song), 0);
  updateTimeLabel(0);
  showScreen("screen-viewer");
}

function updateTimeLabel(t) {
  $("viewer-time").textContent = formatDuration(t) + " / " + formatDuration(totalDuration(previewSong));
}

function previewLoop(ts) {
  const timeline = buildTimeline(previewSong);
  if (previewStart === null) previewStart = ts;
  const t = (ts - previewStart) / 1000;
  const total = totalDuration(previewSong);
  const canvas = $("video-canvas");
  drawFrame(canvas.getContext("2d"), canvas.width, canvas.height, timeline, Math.min(t, total));
  updateTimeLabel(Math.min(t, total));
  if (t >= total) {
    stopPreview();
    return;
  }
  previewRAF = requestAnimationFrame(previewLoop);
}

async function onExport() {
  if (!previewSong) return;
  const supported = await pickAvcCodec();
  if (!supported) {
    viewerMsg("Export impossible : ce navigateur ne gère pas WebCodecs/H.264. Utilise Chrome, Edge ou Safari récents.", "error");
    return;
  }
  $("btn-export").disabled = true;
  stopPreview();
  $("export-progress-wrap").classList.remove("hidden");
  viewerMsg("Export en cours, ça peut prendre quelques instants…");
  try {
    const blob = await exportSongToMp4(previewSong, p => {
      const pct = Math.round(p * 100);
      $("export-progress").value = pct;
      setMsg("export-percent", pct + " %");
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (previewSong.title || "lyrics-video").replace(/[^\w\-À-ÿ ]+/g, "").trim().replace(/\s+/g, "-") + ".mp4";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    viewerMsg("Vidéo exportée ✔ (" + (blob.size / 1048576).toFixed(1) + " Mo)", "ok");
  } catch (e) {
    viewerMsg("Échec de l'export : " + (e && e.message ? e.message : e), "error");
  }
  $("btn-export").disabled = false;
}

async function ghFetch(path, options) {
  const token = localStorage.getItem(GIST_TOKEN_KEY);
  if (!token) throw new Error("Aucun token enregistré.");
  return fetch("https://api.github.com" + path, Object.assign({}, options || {}, {
    headers: Object.assign({
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token
    }, (options && options.headers) || {})
  }));
}

async function findGist() {
  const cached = localStorage.getItem(GIST_ID_KEY);
  if (cached) {
    try {
      const res = await ghFetch("/gists/" + cached);
      if (res.ok) return await res.json();
    } catch (e) {}
    localStorage.removeItem(GIST_ID_KEY);
  }
  const res = await ghFetch("/gists?per_page=100");
  if (!res.ok) throw new Error("Impossible de lister les gists (" + res.status + ").");
  const gists = await res.json();
  return gists.find(g =>
    g.description === GIST_DESCRIPTION && g.files && g.files[GIST_FILENAME]
  ) || null;
}

async function saveToken() {
  const val = $("token-input").value.trim();
  if (!val) {
    cloudMsg("Entre un token avant de l'enregistrer.");
    return;
  }
  localStorage.setItem(GIST_TOKEN_KEY, val);
  try {
    const res = await fetch("https://api.github.com/user", {
      headers: { "Authorization": "Bearer " + val, "Accept": "application/vnd.github+json" }
    });
    if (res.ok) {
      const me = await res.json();
      cloudMsg("Token enregistré ✔ (connecté : " + me.login + ")");
    } else {
      localStorage.removeItem(GIST_TOKEN_KEY);
      cloudMsg("Token invalide — rien n'a été enregistré.");
    }
  } catch (e) {
    cloudMsg("Impossible de vérifier le token (réseau ?).");
  }
}

async function cloudSave() {
  if (!localStorage.getItem(GIST_TOKEN_KEY)) {
    cloudMsg("Enregistre d'abord un token GitHub.");
    return;
  }
  cloudMsg("Sauvegarde en cours…");
  try {
    const content = JSON.stringify(loadSongs(), null, 2);
    let gist = await findGist();
    let res;
    if (gist) {
      res = await ghFetch("/gists/" + gist.id, {
        method: "PATCH",
        body: JSON.stringify({ files: { [GIST_FILENAME]: { content } } })
      });
    } else {
      res = await ghFetch("/gists", {
        method: "POST",
        body: JSON.stringify({
          description: GIST_DESCRIPTION,
          public: false,
          files: { [GIST_FILENAME]: { content } }
        })
      });
    }
    if (!res.ok) throw new Error("GitHub a répondu " + res.status);
    gist = await res.json();
    localStorage.setItem(GIST_ID_KEY, gist.id);
    cloudMsg("Sauvegarde en ligne ✔ (" + loadSongs().length + " lyrics-video(s))");
  } catch (e) {
    cloudMsg("Échec de la sauvegarde : " + e.message);
  }
}

async function cloudLoad() {
  if (!localStorage.getItem(GIST_TOKEN_KEY)) {
    cloudMsg("Enregistre d'abord un token GitHub.");
    return;
  }
  cloudMsg("Récupération en cours…");
  try {
    const gist = await findGist();
    if (!gist) {
      cloudMsg("Aucune sauvegarde en ligne trouvée.");
      return;
    }
    localStorage.setItem(GIST_ID_KEY, gist.id);
    const file = gist.files && gist.files[GIST_FILENAME];
    const cloudSongs = JSON.parse(file.content);
    if (!Array.isArray(cloudSongs)) throw new Error("Contenu de sauvegarde invalide.");
    const local = loadSongs();
    const byId = new Map(local.map(s => [s.id, s]));
    let merged = 0;
    for (const cs of cloudSongs) {
      const ls = byId.get(cs.id);
      if (!ls || (cs.updatedAt || "") > (ls.updatedAt || "")) {
        byId.set(cs.id, cs);
        merged++;
      }
    }
    saveSongsLocal([...byId.values()]);
    cloudMsg("Sauvegarde récupérée ✔ (" + merged + " lyrics-video(s) mis à jour)");
  } catch (e) {
    cloudMsg("Échec de la récupération : " + e.message);
  }
}

function bindEvents() {
  $("btn-new").addEventListener("click", () => openEditor(null, "home"));
  $("btn-library").addEventListener("click", () => { renderLibrary(); showScreen("screen-library"); });

  $("btn-add-row").addEventListener("click", () => {
    currentSong.paragraphs.push({ text: "", duration: 30 });
    renderRows();
  });

  $("btn-view-export").addEventListener("click", () => {
    collectEditor();
    if (!editorIsValid(currentSong)) {
      setMsg("editor-msg", "");
      alert("Ajoute au moins un paragraphe avec du texte et une durée supérieure à 0.");
      return;
    }
    openViewer(currentSong);
  });

  $("btn-save-local").addEventListener("click", () => {
    collectEditor();
    if (!currentSong.title) {
      alert("Donne un titre à ta chanson avant d'enregistrer.");
      return;
    }
    upsertSong(JSON.parse(JSON.stringify(currentSong)));
    setMsg("editor-msg", "Enregistré dans mes lyrics-videos ✔");
  });

  $("btn-editor-back").addEventListener("click", () => {
    if (editorOrigin === "library") { renderLibrary(); showScreen("screen-library"); }
    else showScreen("screen-home");
  });

  $("btn-library-back").addEventListener("click", () => showScreen("screen-home"));

  $("btn-play").addEventListener("click", () => {
    $("btn-play").classList.add("hidden");
    $("btn-stop").classList.remove("hidden");
    previewRAF = requestAnimationFrame(previewLoop);
  });
  $("btn-stop").addEventListener("click", stopPreview);
  $("btn-export").addEventListener("click", onExport);
  $("btn-viewer-back").addEventListener("click", () => openEditor(previewSong, editorOrigin));

  $("btn-save-token").addEventListener("click", saveToken);
  $("btn-cloud-save").addEventListener("click", cloudSave);
  $("btn-cloud-load").addEventListener("click", cloudLoad);
}

bindEvents();
showScreen("screen-home");
cloudMsg(localStorage.getItem(GIST_TOKEN_KEY) ? "Token enregistré ✔" : "");

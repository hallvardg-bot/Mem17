const STORAGE_KEY = 'memorytrail-v17-tours';
const DRAFT_KEY = 'memorytrail-v17-draft';
const DEFAULT_CENTER = [60.39299, 5.32415];

const state = {
  screen: 'home',
  builderMap: null,
  playerMap: null,
  builderMarkers: [],
  previewMarker: null,
  previewCircle: null,
  selectedLatLng: null,
  stops: [],
  editingTourId: null,
  playingTour: null,
  playingIndex: 0,
  playerUserMarker: null,
  playerStopMarker: null,
  playerCircle: null,
  arrived: false,
  currentMedia: null
};

const $ = (id) => document.getElementById(id);

document.addEventListener('DOMContentLoaded', init);

function init() {
  bindNavigation();
  bindBuilder();
  bindLibrary();
  bindPlayer();
  renderCountdown();
  renderContentFields();
  renderUnlockFields();
  renderLibrary();
  renderDraftCard();
}


function bindNavigation() {
  $('newTourBtn').addEventListener('click', startNewTour);
  $('libraryBtn').addEventListener('click', () => showScreen('library'));
  $('resumeDraftBtn')?.addEventListener('click', resumeDraft);
  $('discardDraftBtn')?.addEventListener('click', discardDraft);

  $('backBtn').addEventListener('click', () => {
    if (state.screen === 'builder' || state.screen === 'library' || state.screen === 'player') {
      showScreen('home');
    }
  });
}

function showScreen(screen) {
  state.screen = screen;
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  $(`screen-${screen}`).classList.add('active');
  $('backBtn').classList.toggle('hidden', screen === 'home');
  if (screen === 'builder') initBuilderMap();
  if (screen === 'library') renderLibrary();
  if (screen === 'player') initPlayerMap();
}

function renderCountdown() {
  const target = new Date();
  target.setMonth(4);
  target.setDate(15);
  const now = new Date();
  if (target < now) target.setFullYear(target.getFullYear() + 1);
  const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  $('countdownText').textContent = `Bursdag – ${diff} dager igjen`;
}

function initBuilderMap() {
  if (!state.builderMap) {
    state.builderMap = L.map('builderMap').setView(DEFAULT_CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.builderMap);
    state.builderMap.on('click', (e) => {
      state.selectedLatLng = e.latlng;
      drawPreviewSelection();
      openStopModal();
    });
  }
  setTimeout(() => state.builderMap.invalidateSize(), 80);
  redrawBuilderStops();
  setSaveState('Lagret');
}


function drawPreviewSelection() {
  clearPreviewSelection();
  if (!state.selectedLatLng) return;
  const radius = Number($('stopRadius').value || 40);
  state.previewMarker = L.marker(state.selectedLatLng).addTo(state.builderMap);
  state.previewCircle = L.circle(state.selectedLatLng, {
    radius,
    color: '#d97242',
    fillColor: '#d97242',
    fillOpacity: 0.14
  }).addTo(state.builderMap);
}

function clearPreviewSelection() {
  if (state.previewMarker) state.previewMarker.remove();
  if (state.previewCircle) state.previewCircle.remove();
  state.previewMarker = null;
  state.previewCircle = null;
}

function redrawBuilderStops() {
  state.builderMarkers.forEach(x => x.remove());
  state.builderMarkers = [];
  if (!state.builderMap) return;
  state.stops.forEach((stop, i) => {
    const marker = L.marker([stop.lat, stop.lng]).addTo(state.builderMap);
    marker.bindPopup(`<strong>${escapeHtml(stop.title || `Stopp ${i+1}`)}</strong><br>${escapeHtml(stop.contentTypeLabel)}`);
    state.builderMarkers.push(marker);
  });
}

function bindBuilder() {
  $('stopRadius').addEventListener('change', drawPreviewSelection);
  $('openLibraryFromBuilderBtn')?.addEventListener('click', () => showScreen('library'));
  $('tourTitle').addEventListener('input', autoSaveDraft);
  $('contentType').addEventListener('change', () => {
    state.currentMedia = null;
    renderContentFields();
  });
  $('unlockType').addEventListener('change', renderUnlockFields);
  $('saveStopBtn').addEventListener('click', saveStopFromModal);
  $('cancelStopBtn').addEventListener('click', closeStopModal);
  $('closeModalBtn').addEventListener('click', closeStopModal);
  $('saveTourBtn').addEventListener('click', saveTour);
}

function openStopModal() {
  $('stopModal').classList.remove('hidden');
  $('pickedCoords').textContent = `${state.selectedLatLng.lat.toFixed(5)}, ${state.selectedLatLng.lng.toFixed(5)}`;
  $('stopTitle').value = `Stopp ${state.stops.length + 1}`;
  $('contentType').value = 'video';
  $('unlockType').value = 'photo';
  $('stopRadius').value = '40';
  state.currentMedia = null;
  renderContentFields();
  renderUnlockFields();
}

function closeStopModal() {
  $('stopModal').classList.add('hidden');
  state.selectedLatLng = null;
  state.currentMedia = null;
  clearPreviewSelection();
}

function renderContentFields() {
  const wrap = $('contentFields');
  const type = $('contentType').value;
  if (type === 'video') {
    wrap.innerHTML = `
      <label class="field"><span>Tekst til video-hint</span><textarea id="contentText" rows="3" placeholder="F.eks. Gå til husken vi alltid bruker."></textarea></label>
      <label class="field"><span>Velg video</span><input id="contentFile" type="file" accept="video/*"></label>
      <div id="mediaPreview" class="media-preview muted">Ingen video valgt ennå.</div>`;
  } else if (type === 'image') {
    wrap.innerHTML = `
      <label class="field"><span>Bildetekst / hint</span><textarea id="contentText" rows="3" placeholder="F.eks. Se godt på dette stedet."></textarea></label>
      <label class="field"><span>Velg bilde</span><input id="contentFile" type="file" accept="image/*"></label>
      <div id="mediaPreview" class="media-preview muted">Ingen bilde valgt ennå.</div>`;
  } else if (type === 'riddle') {
    wrap.innerHTML = `
      <label class="field"><span>Gåte</span><textarea id="contentText" rows="4" placeholder="Skriv gåten her."></textarea></label>
      <label class="field"><span>Riktig svar</span><input id="riddleAnswer" type="text" placeholder="F.eks. huske"></label>`;
  } else {
    wrap.innerHTML = `
      <label class="field"><span>Historie / minne</span><textarea id="contentText" rows="5" placeholder="Skriv en historie eller et minne om stedet."></textarea></label>`;
  }

  const fileInput = $('contentFile');
  if (fileInput) {
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) {
        state.currentMedia = null;
        renderMediaPreview();
        return;
      }
      state.currentMedia = {
        name: file.name,
        mime: file.type,
        dataUrl: await fileToDataUrl(file)
      };
      renderMediaPreview();
    });
  }
  renderMediaPreview();
}

function renderMediaPreview() {
  const preview = $('mediaPreview');
  if (!preview) return;
  if (!state.currentMedia) {
    preview.classList.add('muted');
    preview.innerHTML = 'Ingen fil valgt ennå.';
    return;
  }
  preview.classList.remove('muted');
  if (state.currentMedia.mime.startsWith('image/')) {
    preview.innerHTML = `<img src="${state.currentMedia.dataUrl}" alt=""><div class="mt12">${escapeHtml(state.currentMedia.name)}</div>`;
  } else if (state.currentMedia.mime.startsWith('video/')) {
    preview.innerHTML = `<video controls src="${state.currentMedia.dataUrl}"></video><div class="mt12">${escapeHtml(state.currentMedia.name)}</div>`;
  } else {
    preview.textContent = state.currentMedia.name;
  }
}

function renderUnlockFields() {
  const wrap = $('unlockFields');
  const unlockType = $('unlockType').value;
  if (unlockType === 'photo') {
    wrap.innerHTML = `<p class="muted">Når stoppet er åpnet, må brukeren laste opp eller ta et bilde for å gå videre.</p>`;
  } else if (unlockType === 'answer') {
    wrap.innerHTML = `<label class="field"><span>Riktig svar for å gå videre</span><input id="unlockAnswer" type="text" placeholder="F.eks. huske"></label>`;
  } else {
    wrap.innerHTML = `<p class="muted">Når stoppet er sett, går turen automatisk videre.</p>`;
  }
}

function saveStopFromModal() {
  if (!state.selectedLatLng) {
    alert('Velg sted på kartet først.');
    return;
  }

  const contentType = $('contentType').value;
  const unlockType = $('unlockType').value;
  const stop = {
    id: cryptoRandomId(),
    title: $('stopTitle').value.trim() || `Stopp ${state.stops.length + 1}`,
    lat: state.selectedLatLng.lat,
    lng: state.selectedLatLng.lng,
    radius: Number($('stopRadius').value || 40),
    contentType,
    contentTypeLabel: labelForContentType(contentType),
    unlockType,
    text: $('contentText')?.value?.trim() || '',
    media: state.currentMedia ? { ...state.currentMedia } : null,
    riddleAnswer: $('riddleAnswer')?.value?.trim() || '',
    unlockAnswer: $('unlockAnswer')?.value?.trim() || ''
  };

  if ((contentType === 'video' || contentType === 'image') && !stop.media) {
    alert('Velg en video eller et bilde først.');
    return;
  }
  if (contentType === 'riddle' && !stop.riddleAnswer) {
    alert('Skriv riktig svar på gåten.');
    return;
  }
  if (unlockType === 'answer' && !stop.unlockAnswer) {
    alert('Skriv inn svaret som skal låse opp neste stopp.');
    return;
  }

  state.stops.push(stop);
  renderStops();
  autoSaveDraft();
  redrawBuilderStops();
  updateStopCount();
  closeStopModal();
}

function renderStops() {
  const list = $('stopsList');
  if (!state.stops.length) {
    list.className = 'list-empty';
    list.textContent = 'Ingen stopp ennå.';
    return;
  }
  list.className = '';
  list.innerHTML = state.stops.map((stop, i) => {
    return `
      <div class="stop-item">
        <strong>${i + 1}. ${escapeHtml(stop.title)}</strong>
        <div class="item-meta">${escapeHtml(stop.contentTypeLabel)} · ${unlockLabel(stop.unlockType)} · ${stop.radius} m</div>
        <div class="item-meta">${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}</div>
        <div class="item-actions">
          <button class="ghost small-btn" data-remove-stop="${stop.id}">Slett</button>
        </div>
      </div>`;
  }).join('');
  list.querySelectorAll('[data-remove-stop]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.stops = state.stops.filter(s => s.id !== btn.dataset.removeStop);
      renderStops();
      redrawBuilderStops();
      updateStopCount();
      autoSaveDraft();
    });
  });
}

function updateStopCount() {
  $('stopCount').textContent = String(state.stops.length);
}

function startNewTour() {
  state.stops = [];
  state.editingTourId = null;
  $('tourTitle').value = '';
  updateStopCount();
  renderStops();
  redrawBuilderStops();
  setSaveState('Ikke lagret');
  clearDraft();
  showScreen('builder');
}

function saveTour() {
  const title = $('tourTitle').value.trim();
  if (!title) return alert('Gi turen en tittel først.');
  if (!state.stops.length) return alert('Legg inn minst ett stopp først.');

  const tours = loadTours();
  const existing = tours.find(t => t.id === state.editingTourId);
  const tour = {
    id: state.editingTourId || cryptoRandomId(),
    title,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    stops: state.stops
  };

  const idx = tours.findIndex(t => t.id === tour.id);
  if (idx >= 0) tours[idx] = tour;
  else tours.unshift(tour);

  saveTours(tours);
  state.editingTourId = tour.id;
  clearDraft();
  setSaveState('Lagret');
  renderLibrary();
  showScreen('library');
  alert('Turen er lagret og ligger under Mine turer.');
}

function bindLibrary() {
  $('copyShareBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('sharePayload').value);
      alert('Kopiert.');
    } catch {
      alert('Kunne ikke kopiere automatisk.');
    }
  });

  $('importBtn').addEventListener('click', () => {
    const raw = $('sharePayload').value.trim();
    if (!raw) return alert('Lim inn delingsdata først.');
    try {
      const data = JSON.parse(raw);
      if (!data || !data.stops || !Array.isArray(data.stops)) throw new Error('Ugyldig turdata');
      const tours = loadTours();
      const imported = { ...data, id: cryptoRandomId(), importedAt: new Date().toISOString() };
      tours.unshift(imported);
      saveTours(tours);
      renderLibrary();
      alert('Tur importert.');
    } catch (err) {
      alert('Kunne ikke importere turen.');
    }
  });
}

function renderLibrary() {
  const tours = loadTours();
  const list = $('tourList');
  if (!tours.length) {
    list.className = 'list-empty';
    list.textContent = 'Ingen lagrede turer ennå.';
    return;
  }

  list.className = '';
  list.innerHTML = tours.map(tour => {
    return `
      <div class="tour-item">
        <strong>${escapeHtml(tour.title)}</strong>
        <div class="item-meta">${tour.stops.length} stopp</div>
        <div class="item-actions">
          <button class="secondary small-btn" data-edit="${tour.id}">Rediger</button>
          <button class="primary small-btn" data-play="${tour.id}">Bruk tur</button>
          <button class="ghost small-btn" data-share="${tour.id}">Del</button>
          <button class="ghost small-btn" data-delete="${tour.id}">Slett</button>
        </div>
      </div>`;
  }).join('');

  list.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => editTour(btn.dataset.edit)));
  list.querySelectorAll('[data-play]').forEach(btn => btn.addEventListener('click', () => playTour(btn.dataset.play)));
  list.querySelectorAll('[data-share]').forEach(btn => btn.addEventListener('click', () => shareTour(btn.dataset.share)));
  list.querySelectorAll('[data-delete]').forEach(btn => btn.addEventListener('click', () => deleteTour(btn.dataset.delete)));
}

function editTour(id) {
  const tour = loadTours().find(t => t.id === id);
  if (!tour) return;
  state.editingTourId = tour.id;
  $('tourTitle').value = tour.title;
  state.stops = JSON.parse(JSON.stringify(tour.stops));
  renderStops();
  updateStopCount();
  showScreen('builder');
  redrawBuilderStops();
  setSaveState('Lagret');
}


function deleteTour(id) {
  const tours = loadTours().filter(t => t.id !== id);
  saveTours(tours);
  renderLibrary();
  renderDraftCard();
}


function shareTour(id) {
  const tour = loadTours().find(t => t.id === id);
  if (!tour) return;
  $('sharePayload').value = JSON.stringify(tour);
  showScreen('library');
}

function playTour(id) {
  const tour = loadTours().find(t => t.id === id);
  if (!tour) return;
  state.playingTour = JSON.parse(JSON.stringify(tour));
  state.playingIndex = 0;
  state.arrived = false;
  $('completeCard').classList.add('hidden');
  $('unlockCard').classList.remove('hidden');
  $('playerTourTitle').textContent = tour.title;
  showScreen('player');
  renderCurrentPlayerStop();
}

function initPlayerMap() {
  if (!state.playerMap) {
    state.playerMap = L.map('playerMap').setView(DEFAULT_CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.playerMap);
  }
  setTimeout(() => state.playerMap.invalidateSize(), 80);
}

function bindPlayer() {
  $('locateBtn').addEventListener('click', locateUser);
  $('simulateBtn').addEventListener('click', () => {
    if (!state.playingTour) return;
    setArrived(true);
  });
  $('playAgainBtn').addEventListener('click', () => {
    if (!state.playingTour) return;
    state.playingIndex = 0;
    setArrived(false);
    $('completeCard').classList.add('hidden');
    $('unlockCard').classList.remove('hidden');
    renderCurrentPlayerStop();
  });
}

function renderCurrentPlayerStop() {
  const stop = state.playingTour?.stops?.[state.playingIndex];
  if (!stop) return finishPlay();
  $('playerProgress').textContent = `Stopp ${state.playingIndex + 1} av ${state.playingTour.stops.length}`;
  $('currentStopTitle').textContent = stop.title;
  $('distanceText').textContent = `Gå til stedet for å låse opp innholdet. Sonen er ${stop.radius} meter.`;
  $('arrivalBanner').classList.add('hidden');
  $('contentOutput').classList.add('locked');
  $('contentOutput').textContent = 'Innholdet vises når du er innenfor sonen.';
  renderPlayerMapStop(stop);
  renderUnlockArea(stop, false);
}

function renderPlayerMapStop(stop) {
  if (state.playerStopMarker) state.playerStopMarker.remove();
  if (state.playerCircle) state.playerCircle.remove();
  state.playerStopMarker = L.marker([stop.lat, stop.lng]).addTo(state.playerMap);
  state.playerCircle = L.circle([stop.lat, stop.lng], {
    radius: stop.radius,
    color: '#d97242',
    fillColor: '#d97242',
    fillOpacity: 0.12
  }).addTo(state.playerMap);
  state.playerMap.setView([stop.lat, stop.lng], 15);
}

function locateUser() {
  if (!navigator.geolocation) return alert('Geolokasjon støttes ikke her.');
  navigator.geolocation.getCurrentPosition((pos) => {
    const latlng = [pos.coords.latitude, pos.coords.longitude];
    if (state.playerUserMarker) state.playerUserMarker.remove();
    state.playerUserMarker = L.marker(latlng).addTo(state.playerMap);
    const stop = state.playingTour?.stops?.[state.playingIndex];
    if (!stop) return;
    const dist = state.playerMap.distance(latlng, [stop.lat, stop.lng]);
    $('distanceText').textContent = `Du er ${Math.round(dist)} meter unna. Sonen er ${stop.radius} meter.`;
    if (dist <= stop.radius) setArrived(true);
  }, () => alert('Kunne ikke hente posisjon.'));
}

function setArrived(value) {
  state.arrived = value;
  const stop = state.playingTour?.stops?.[state.playingIndex];
  if (!stop) return;
  if (!value) {
    $('arrivalBanner').classList.add('hidden');
    $('contentOutput').classList.add('locked');
    $('contentOutput').textContent = 'Innholdet vises når du er innenfor sonen.';
    renderUnlockArea(stop, false);
    return;
  }
  $('arrivalBanner').classList.remove('hidden');
  $('contentOutput').classList.remove('locked');
  $('contentOutput').innerHTML = renderStopContent(stop);
  renderUnlockArea(stop, true);
}

function renderStopContent(stop) {
  let html = '';
  if (stop.contentType === 'video') {
    html += `<div><strong>Video-hint</strong></div>`;
    if (stop.text) html += `<p>${escapeHtml(stop.text)}</p>`;
    if (stop.media?.dataUrl) html += `<video controls src="${stop.media.dataUrl}"></video>`;
  } else if (stop.contentType === 'image') {
    html += `<div><strong>Bilde-hint</strong></div>`;
    if (stop.text) html += `<p>${escapeHtml(stop.text)}</p>`;
    if (stop.media?.dataUrl) html += `<img src="${stop.media.dataUrl}" alt="">`;
  } else if (stop.contentType === 'riddle') {
    html += `<div><strong>Gåte</strong></div><p>${escapeHtml(stop.text || '')}</p>`;
  } else {
    html += `<div><strong>Historie</strong></div><p>${escapeHtml(stop.text || '')}</p>`;
  }
  return html;
}

function renderUnlockArea(stop, active) {
  const wrap = $('unlockOutput');
  if (!active) {
    wrap.innerHTML = `<p class="muted">Lås opp stoppet først ved å komme innenfor sonen.</p>`;
    return;
  }

  if (stop.unlockType === 'auto') {
    wrap.innerHTML = `<p class="muted">Trykk for å gå videre.</p><button id="nextStopBtn" class="primary">Neste stopp</button>`;
    $('nextStopBtn').addEventListener('click', goNextStop);
  } else if (stop.unlockType === 'answer') {
    wrap.innerHTML = `
      <div class="unlock-inline">
        <input id="answerInput" type="text" placeholder="Skriv svar">
        <button id="answerBtn" class="primary">Sjekk svar</button>
      </div>`;
    $('answerBtn').addEventListener('click', () => {
      const val = $('answerInput').value.trim().toLowerCase();
      if (val && val === (stop.unlockAnswer || stop.riddleAnswer || '').trim().toLowerCase()) {
        goNextStop();
      } else {
        alert('Feil svar.');
      }
    });
  } else {
    wrap.innerHTML = `
      <label class="field">
        <span>Ta eller velg et bilde for å gå videre</span>
        <input id="proofPhoto" type="file" accept="image/*" capture="environment">
      </label>
      <div id="proofPreview" class="media-preview muted">Ingen bilde valgt ennå.</div>
      <button id="proofBtn" class="primary mt12">Bruk bilde og gå videre</button>`;
    $('proofPhoto').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const preview = $('proofPreview');
      if (!file) {
        preview.textContent = 'Ingen bilde valgt ennå.';
        return;
      }
      const url = await fileToDataUrl(file);
      preview.classList.remove('muted');
      preview.innerHTML = `<img src="${url}" alt="">`;
      preview.dataset.ready = '1';
    });
    $('proofBtn').addEventListener('click', () => {
      if ($('proofPreview').dataset.ready === '1') goNextStop();
      else alert('Velg et bilde først.');
    });
  }
}

function goNextStop() {
  state.playingIndex += 1;
  state.arrived = false;
  if (state.playingIndex >= state.playingTour.stops.length) {
    finishPlay();
    return;
  }
  renderCurrentPlayerStop();
}

function finishPlay() {
  $('completeCard').classList.remove('hidden');
  $('unlockCard').classList.add('hidden');
  $('contentOutput').innerHTML = 'Turen er ferdig.';
  $('playerProgress').textContent = `Ferdig`;
}


function autoSaveDraft() {
  const title = $('tourTitle')?.value?.trim() || '';
  const hasContent = title || state.stops.length;
  if (!hasContent) {
    clearDraft();
    return;
  }
  const draft = {
    id: state.editingTourId || null,
    title,
    stops: state.stops,
    updatedAt: new Date().toISOString()
  };
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  setSaveState('Utkast lagret');
  renderDraftCard();
}

function loadDraft() {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
  } catch {
    return null;
  }
}

function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
  renderDraftCard();
}

function resumeDraft() {
  const draft = loadDraft();
  if (!draft) return;
  state.editingTourId = draft.id || null;
  $('tourTitle').value = draft.title || '';
  state.stops = JSON.parse(JSON.stringify(draft.stops || []));
  renderStops();
  updateStopCount();
  redrawBuilderStops();
  setSaveState('Utkast lastet');
  showScreen('builder');
}

function discardDraft() {
  if (!confirm('Fjerne utkastet?')) return;
  clearDraft();
}

function renderDraftCard() {
  const draft = loadDraft();
  const card = $('draftCard');
  if (!card) return;
  if (!draft || !(draft.title || draft.stops?.length)) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const when = draft.updatedAt ? new Date(draft.updatedAt).toLocaleString('no-NO') : 'nylig';
  $('draftText').textContent = `${draft.title || 'Tur uten navn'} · ${draft.stops?.length || 0} stopp · sist lagret ${when}`;
}

function setSaveState(text) {
  const el = $('saveStateText');
  if (el) el.textContent = text;
}

function loadTours() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveTours(tours) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tours));
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function cryptoRandomId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2, 10);
}

function labelForContentType(type) {
  return ({ video: 'Video', image: 'Bilde', riddle: 'Gåte', story: 'Historie' })[type] || type;
}

function unlockLabel(type) {
  return ({ photo: 'ta bilde', answer: 'skriv svar', auto: 'automatisk videre' })[type] || type;
}

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

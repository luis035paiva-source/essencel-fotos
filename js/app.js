import { CONFIG } from './config.js';
import { loadModels, extractPrimaryFace, findMatchingPhotos } from './face-engine.js';

const PAGE_SIZE = 24;

const el = {
  homeView: document.getElementById('home-view'),
  siteTitle: document.getElementById('site-title'),
  siteSubtitle: document.getElementById('site-subtitle'),
  eventsGrid: document.getElementById('events-grid'),
  homeEmpty: document.getElementById('home-empty'),
  notFoundView: document.getElementById('not-found-view'),
  eventView: document.getElementById('event-view'),
  backToHome: document.getElementById('back-to-home'),
  pinGate: document.getElementById('pin-gate'),
  pinForm: document.getElementById('pin-form'),
  pinInput: document.getElementById('pin-input'),
  pinError: document.getElementById('pin-error'),
  eventName: document.getElementById('event-name'),
  eventSubtitle: document.getElementById('event-subtitle'),
  indexStats: document.getElementById('index-stats'),
  aiDot: document.getElementById('ai-dot'),
  aiStatus: document.getElementById('ai-status'),
  btnCamera: document.getElementById('btn-camera'),
  btnGallery: document.getElementById('btn-gallery'),
  inputCamera: document.getElementById('input-camera'),
  inputGallery: document.getElementById('input-gallery'),
  queryPanel: document.getElementById('query-panel'),
  queryThumb: document.getElementById('query-thumb'),
  queryMessage: document.getElementById('query-message'),
  btnReset: document.getElementById('btn-reset'),
  precisionSlider: document.getElementById('precision-slider'),
  precisionValue: document.getElementById('precision-value'),
  resultsTitle: document.getElementById('results-title'),
  btnShowAll: document.getElementById('btn-show-all'),
  searchLoading: document.getElementById('search-loading'),
  searchLoadingText: document.getElementById('search-loading-text'),
  galleryGrid: document.getElementById('gallery-grid'),
  loadMoreWrap: document.getElementById('load-more-wrap'),
  btnLoadMore: document.getElementById('btn-load-more'),
  emptyState: document.getElementById('empty-state'),
  emptyText: document.getElementById('empty-text'),
  btnBroaden: document.getElementById('btn-broaden'),
  btnEmptyShowAll: document.getElementById('btn-empty-show-all'),
  cameraModal: document.getElementById('camera-modal'),
  cameraVideo: document.getElementById('camera-video'),
  btnCameraClose: document.getElementById('btn-camera-close'),
  btnSnap: document.getElementById('btn-snap'),
  lightbox: document.getElementById('lightbox'),
  lightboxImg: document.getElementById('lightbox-img'),
  lightboxMeta: document.getElementById('lightbox-meta'),
  lightboxDownload: document.getElementById('lightbox-download'),
  lightboxClose: document.getElementById('lightbox-close'),
  lightboxPrev: document.getElementById('lightbox-prev'),
  lightboxNext: document.getElementById('lightbox-next'),
  toast: document.getElementById('toast')
};

const state = {
  activeEvent: null,
  allPhotos: [],
  displayedItems: [],
  visibleCount: PAGE_SIZE,
  lastQueryDescriptor: null,
  showAllMode: false,
  isAnalyzing: false,
  lightboxIndex: -1,
  lastFocused: null,
  thumbUrl: '',
  cameraStream: null,
  toastTimer: null
};

init();

async function init() {
  el.siteTitle.textContent = CONFIG.siteTitle;
  el.siteSubtitle.textContent = CONFIG.siteSubtitle;

  el.precisionSlider.min = String(CONFIG.minThreshold);
  el.precisionSlider.max = String(CONFIG.maxThreshold);
  el.precisionSlider.value = String(CONFIG.defaultThreshold);
  updatePrecisionLabel(CONFIG.defaultThreshold);

  bindEvents();

  let events = [];
  try {
    const res = await fetch(CONFIG.eventsCatalogPath, { cache: 'no-cache' });
    if (res.ok) {
      const catalog = await res.json();
      events = Array.isArray(catalog.events) ? catalog.events : [];
    }
  } catch {
    events = [];
  }

  const slug = new URLSearchParams(window.location.search).get('evento')?.trim();
  const hasListed = events.some((ev) => ev.listed !== false);

  if (!slug) {
    renderHome(events);
    return;
  }

  const found = events.find((ev) => ev.slug === slug);
  if (!found) {
    el.notFoundView.hidden = false;
    document.title = 'Evento não encontrado';
    return;
  }

  state.activeEvent = found;
  el.backToHome.hidden = !hasListed;
  el.eventName.textContent = found.title || CONFIG.eventName;
  el.eventSubtitle.textContent = found.subtitle || CONFIG.eventSubtitle;
  document.title = found.title || CONFIG.eventName;

  const pinKey = `album_pin_${found.slug}`;
  if (found.pin && sessionStorage.getItem(pinKey) !== found.pin) {
    el.pinInput.inputMode = /^\d+$/.test(found.pin) ? 'numeric' : 'text';
    el.pinGate.hidden = false;
    el.pinInput.focus();
  } else {
    openEventView(found);
  }
}

function renderHome(events) {
  document.title = CONFIG.siteTitle;
  el.homeView.hidden = false;
  const listed = events.filter((ev) => ev.listed !== false);

  if (listed.length === 0) {
    el.homeEmpty.hidden = false;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const ev of listed) {
    const card = document.createElement('article');
    card.className = 'event-card';

    if (ev.cover) {
      const img = document.createElement('img');
      img.className = 'event-card-cover';
      img.src = ev.cover;
      img.alt = ev.title;
      img.loading = 'lazy';
      img.decoding = 'async';
      card.appendChild(img);
    }

    const body = document.createElement('div');
    body.className = 'event-card-body';

    const title = document.createElement('h2');
    title.textContent = ev.title;
    body.appendChild(title);

    const metaParts = [];
    if (ev.date) metaParts.push(formatDate(ev.date));
    if (ev.photoCount) metaParts.push(`${ev.photoCount} fotos`);
    const meta = document.createElement('p');
    meta.className = 'event-card-meta';
    meta.textContent = metaParts.join(' · ');
    body.appendChild(meta);

    const link = document.createElement('a');
    link.className = 'btn btn-primary';
    link.href = `?evento=${encodeURIComponent(ev.slug)}`;
    link.textContent = 'Abrir álbum';
    body.appendChild(link);

    card.appendChild(body);
    frag.appendChild(card);
  }

  el.eventsGrid.appendChild(frag);
}

function formatDate(isoDate) {
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function bindEvents() {
  el.pinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const expected = state.activeEvent?.pin || CONFIG.pin;
    if (el.pinInput.value.trim() === expected) {
      sessionStorage.setItem(`album_pin_${state.activeEvent.slug}`, expected);
      el.pinError.hidden = true;
      el.pinGate.hidden = true;
      openEventView(state.activeEvent);
    } else {
      el.pinError.hidden = false;
      el.pinInput.select();
    }
  });

  el.btnGallery.addEventListener('click', () => el.inputGallery.click());
  el.btnCamera.addEventListener('click', handleCameraTrigger);

  el.inputGallery.addEventListener('change', (e) => onFilePicked(e.target));
  el.inputCamera.addEventListener('change', (e) => onFilePicked(e.target));

  el.precisionSlider.addEventListener('input', () => {
    const val = Number(el.precisionSlider.value);
    updatePrecisionLabel(val);
    if (state.lastQueryDescriptor) {
      state.showAllMode = false;
      el.btnShowAll.textContent = 'Ver todas as fotos';
      applyFilter();
    }
  });

  el.btnReset.addEventListener('click', resetSearch);

  el.btnShowAll.addEventListener('click', () => {
    state.showAllMode = !state.showAllMode;
    renderCurrentView();
  });

  el.btnLoadMore.addEventListener('click', appendMoreCards);

  el.btnBroaden.addEventListener('click', () => {
    const next = Math.min(CONFIG.maxThreshold, Number(el.precisionSlider.value) + 0.06);
    el.precisionSlider.value = next.toFixed(2);
    updatePrecisionLabel(next);
    state.showAllMode = false;
    if (state.lastQueryDescriptor) applyFilter();
  });

  el.btnEmptyShowAll.addEventListener('click', () => {
    state.showAllMode = true;
    renderCurrentView();
  });

  el.btnCameraClose.addEventListener('click', closeCameraModal);
  el.btnSnap.addEventListener('click', captureWebcamFrame);
  el.cameraModal.addEventListener('click', (e) => {
    if (e.target === el.cameraModal) closeCameraModal();
  });

  el.lightboxClose.addEventListener('click', closeLightbox);
  el.lightboxPrev.addEventListener('click', () => stepLightbox(-1));
  el.lightboxNext.addEventListener('click', () => stepLightbox(1));
  el.lightbox.addEventListener('click', (e) => {
    if (e.target.dataset.close === 'true') closeLightbox();
  });

  el.lightboxDownload.addEventListener('click', () => {
    showToast('Baixando foto em qualidade máxima...');
  });

  document.addEventListener('keydown', (e) => {
    if (!el.lightbox.hidden) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    } else if (!el.cameraModal.hidden && e.key === 'Escape') {
      closeCameraModal();
    }
  });

  let touchStartX = 0;
  let touchStartY = 0;
  let multiTouch = false;
  el.lightbox.addEventListener('touchstart', (e) => {
    multiTouch = e.touches.length > 1;
    touchStartX = e.changedTouches[0]?.clientX || 0;
    touchStartY = e.changedTouches[0]?.clientY || 0;
  }, { passive: true });
  el.lightbox.addEventListener('touchend', (e) => {
    if (multiTouch || e.touches.length > 0) return;
    const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
    const dy = (e.changedTouches[0]?.clientY || 0) - touchStartY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      stepLightbox(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
}

async function openEventView(eventObj) {
  el.eventView.hidden = false;

  setAiStatus('loading', 'Carregando reconhecimento facial...');
  loadModels((msg) => setAiStatus('loading', msg))
    .then(() => setAiStatus('ready', 'Reconhecimento pronto para uso'))
    .catch(() => setAiStatus('error', 'Falha ao carregar modelos de IA'));

  try {
    const res = await fetch(eventObj.indexPath, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Falha ao carregar índice');
    const data = await res.json();
    state.allPhotos = Array.isArray(data.photos) ? data.photos : [];
    const total = state.allPhotos.length;
    el.indexStats.textContent = total > 0 ? `${total} fotos disponíveis` : 'Nenhuma foto indexada ainda';
    el.btnShowAll.hidden = true;
    renderCurrentView();
  } catch {
    el.indexStats.textContent = 'Erro ao carregar álbum';
    showToast('Não foi possível carregar o índice de fotos.');
  }
}

function setAiStatus(type, text) {
  el.aiDot.className = `status-dot ${type}`;
  el.aiStatus.textContent = text;
}

async function handleCameraTrigger() {
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  if (isCoarsePointer || !navigator.mediaDevices?.getUserMedia) {
    el.inputCamera.click();
    return;
  }

  try {
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 } },
      audio: false
    });
    el.cameraVideo.srcObject = state.cameraStream;
    el.cameraModal.hidden = false;
    document.body.classList.add('modal-open');
  } catch {
    el.inputCamera.click();
  }
}

function closeCameraModal() {
  el.cameraModal.hidden = true;
  document.body.classList.remove('modal-open');
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((t) => t.stop());
    state.cameraStream = null;
  }
  el.cameraVideo.srcObject = null;
}

function captureWebcamFrame() {
  const video = el.cameraVideo;
  if (!video.videoWidth || !video.videoHeight) return;

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0);

  closeCameraModal();
  canvas.toBlob((blob) => {
    canvas.width = 0;
    canvas.height = 0;
    if (blob) analyzeQueryPhoto(blob);
  }, 'image/jpeg', 0.92);
}

function onFilePicked(input) {
  const file = input.files?.[0];
  input.value = '';
  if (file) analyzeQueryPhoto(file);
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function analyzeQueryPhoto(source) {
  if (state.isAnalyzing) return;
  state.isAnalyzing = true;
  el.btnCamera.disabled = true;
  el.btnGallery.disabled = true;

  if (state.thumbUrl) URL.revokeObjectURL(state.thumbUrl);
  state.thumbUrl = URL.createObjectURL(source);
  el.queryThumb.src = state.thumbUrl;
  el.queryPanel.hidden = false;
  el.queryMessage.textContent = 'Analisando rosto na foto...';

  el.galleryGrid.innerHTML = '';
  el.loadMoreWrap.hidden = true;
  el.emptyState.hidden = true;
  el.btnShowAll.hidden = true;
  el.resultsTitle.textContent = 'Buscando fotos...';
  el.searchLoadingText.textContent = 'Analisando rosto e comparando com o álbum...';
  el.searchLoading.hidden = false;
  el.queryPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  await nextFrame();
  await nextFrame();

  try {
    setAiStatus('loading', 'Analisando rosto...');
    const result = await extractPrimaryFace(source, {
      maxDim: 512,
      onProgress: (msg) => {
        setAiStatus('loading', msg);
        el.searchLoadingText.textContent = msg;
      }
    });
    setAiStatus('ready', 'Reconhecimento pronto para uso');

    if (!result) {
      state.lastQueryDescriptor = null;
      state.displayedItems = [];
      state.showAllMode = false;
      el.resultsTitle.textContent = '0 fotos encontradas';
      el.queryMessage.textContent = 'Nenhum rosto detectado. Tente uma foto mais nítida e de frente.';
      renderEmpty('Nenhum rosto foi identificado na foto enviada. Tente outra foto com o rosto visível e boa iluminação.');
      return;
    }

    state.lastQueryDescriptor = result.face.descriptor;
    state.showAllMode = false;
    el.btnShowAll.hidden = state.allPhotos.length === 0;
    const multiNote = result.totalFaces > 1
      ? ` (${result.totalFaces} rostos na foto — usando o principal)`
      : '';
    el.queryMessage.textContent = `Rosto identificado!${multiNote}`;
    applyFilter();
  } catch {
    setAiStatus('error', 'Erro ao analisar a foto');
    el.resultsTitle.textContent = 'Erro na busca';
    el.queryMessage.textContent = 'Não foi possível processar essa imagem.';
    renderEmpty('Não foi possível processar a imagem enviada neste aparelho. Tente outra foto.');
    showToast('Erro ao processar a foto enviada.');
  } finally {
    state.isAnalyzing = false;
    el.btnCamera.disabled = false;
    el.btnGallery.disabled = false;
    el.searchLoading.hidden = true;
  }
}

function applyFilter() {
  const threshold = Number(el.precisionSlider.value);
  const matches = findMatchingPhotos(state.lastQueryDescriptor, state.allPhotos, threshold);
  state.displayedItems = matches.map((m) => ({
    photo: m.photo,
    distance: m.distance
  }));
  state.visibleCount = PAGE_SIZE;
  renderGallery(true);
}

function renderCurrentView() {
  el.btnShowAll.hidden = !state.lastQueryDescriptor || state.allPhotos.length === 0;
  if (state.showAllMode) {
    state.displayedItems = state.allPhotos.map((photo) => ({ photo, distance: null }));
    state.visibleCount = PAGE_SIZE;
    el.btnShowAll.textContent = state.lastQueryDescriptor ? 'Voltar aos resultados' : 'Ver todas as fotos';
    renderGallery(false);
    return;
  }

  el.btnShowAll.textContent = 'Ver todas as fotos';
  if (state.lastQueryDescriptor) {
    applyFilter();
  } else {
    state.displayedItems = state.allPhotos.map((photo) => ({ photo, distance: null }));
    state.visibleCount = PAGE_SIZE;
    renderGallery(false);
  }
}

function renderGallery(isSearchResult) {
  const items = state.displayedItems;
  el.resultsTitle.textContent = isSearchResult
    ? `${items.length} ${items.length === 1 ? 'foto encontrada' : 'fotos encontradas'}`
    : `Todas as fotos (${items.length})`;

  el.galleryGrid.innerHTML = '';
  el.loadMoreWrap.hidden = true;

  if (items.length === 0) {
    const msg = isSearchResult
      ? 'Nenhuma foto encontrada com esse rosto nessa precisão. Você pode ampliar a busca abaixo ou ver o álbum completo.'
      : 'Ainda não há fotos publicadas neste álbum.';
    renderEmpty(msg);
    return;
  }

  el.emptyState.hidden = true;
  appendRange(0, Math.min(state.visibleCount, items.length));
  updateLoadMoreButton();
}

function appendMoreCards() {
  const start = state.visibleCount;
  state.visibleCount = Math.min(state.displayedItems.length, state.visibleCount + PAGE_SIZE);
  appendRange(start, state.visibleCount);
  updateLoadMoreButton();
}

function appendRange(start, end) {
  const frag = document.createDocumentFragment();
  for (let index = start; index < end; index++) {
    frag.appendChild(createPhotoCard(state.displayedItems[index], index));
  }
  el.galleryGrid.appendChild(frag);
}

function createPhotoCard(item, index) {
  const card = document.createElement('article');
  card.className = 'photo-card';

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'photo-open';
  openBtn.setAttribute('aria-label', `Abrir foto ${item.photo.name || index + 1}`);
  openBtn.addEventListener('click', () => openLightbox(index));

  const img = document.createElement('img');
  img.src = item.photo.file;
  img.alt = item.photo.name || `Foto ${index + 1}`;
  img.loading = 'lazy';
  img.decoding = 'async';
  openBtn.appendChild(img);
  card.appendChild(openBtn);

  if (item.distance !== null) {
    const badge = document.createElement('span');
    badge.className = 'match-badge';
    badge.textContent = item.distance <= 0.44 ? 'Muito parecida' : 'Parecida';
    card.appendChild(badge);
  }

  const dl = document.createElement('a');
  dl.className = 'card-download';
  configureDownloadLink(dl, item.photo);
  dl.title = 'Baixar em qualidade máxima';
  dl.setAttribute('aria-label', `Baixar ${item.photo.name || 'foto'} em qualidade máxima`);
  dl.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  dl.addEventListener('click', () => showToast('Baixando foto em qualidade máxima...'));
  card.appendChild(dl);

  return card;
}

function updateLoadMoreButton() {
  const total = state.displayedItems.length;
  const shown = Math.min(state.visibleCount, total);
  if (shown >= total) {
    el.loadMoreWrap.hidden = true;
    return;
  }
  el.btnLoadMore.textContent = `Carregar mais fotos (${shown} de ${total})`;
  el.loadMoreWrap.hidden = false;
}

function renderEmpty(message) {
  el.galleryGrid.innerHTML = '';
  el.loadMoreWrap.hidden = true;
  el.emptyText.textContent = message;
  const canBroaden = Boolean(state.lastQueryDescriptor)
    && Number(el.precisionSlider.value) < CONFIG.maxThreshold;
  el.btnBroaden.hidden = !canBroaden;
  el.btnEmptyShowAll.hidden = state.allPhotos.length === 0;
  el.emptyState.hidden = false;
  el.emptyState.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function configureDownloadLink(anchor, photo) {
  const url = photo.downloadUrl || photo.file;
  const filename = photo.name || photo.file.split('/').pop() || 'foto.jpg';
  anchor.href = url;
  if (/^https?:/i.test(url)) {
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    anchor.removeAttribute('download');
  } else {
    anchor.removeAttribute('target');
    anchor.removeAttribute('rel');
    anchor.download = filename;
  }
}

function openLightbox(index) {
  state.lastFocused = document.activeElement;
  state.lightboxIndex = index;
  const single = state.displayedItems.length <= 1;
  el.lightboxPrev.hidden = single;
  el.lightboxNext.hidden = single;
  updateLightbox();
  el.lightbox.hidden = false;
  document.body.classList.add('modal-open');
  el.lightboxClose.focus({ preventScroll: true });
}

function closeLightbox() {
  el.lightbox.hidden = true;
  document.body.classList.remove('modal-open');
  el.lightboxImg.removeAttribute('src');
  state.lightboxIndex = -1;
  if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
    state.lastFocused.focus({ preventScroll: true });
  }
  state.lastFocused = null;
}

function stepLightbox(delta) {
  const total = state.displayedItems.length;
  if (total === 0) return;
  state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
  updateLightbox();
}

function updateLightbox() {
  const item = state.displayedItems[state.lightboxIndex];
  if (!item) return;
  el.lightboxImg.src = item.photo.file;
  const label = item.photo.name || `Foto ${state.lightboxIndex + 1}`;
  el.lightboxMeta.textContent = `${label} (${state.lightboxIndex + 1} de ${state.displayedItems.length})`;
  configureDownloadLink(el.lightboxDownload, item.photo);
}

function resetSearch() {
  state.lastQueryDescriptor = null;
  state.showAllMode = false;
  if (state.thumbUrl) {
    URL.revokeObjectURL(state.thumbUrl);
    state.thumbUrl = '';
  }
  el.queryPanel.hidden = true;
  el.searchLoading.hidden = true;
  el.precisionSlider.value = String(CONFIG.defaultThreshold);
  updatePrecisionLabel(CONFIG.defaultThreshold);
  renderCurrentView();
}

function updatePrecisionLabel(value) {
  if (value <= 0.46) el.precisionValue.textContent = 'Mais exata';
  else if (value <= 0.56) el.precisionValue.textContent = 'Equilibrada';
  else el.precisionValue.textContent = 'Mais abrangente';
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  el.toast.textContent = message;
  el.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2600);
}

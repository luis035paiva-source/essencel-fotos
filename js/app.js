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
  mediaTabs: document.getElementById('media-tabs'),
  tabPhotos: document.getElementById('tab-photos'),
  tabEditedVideos: document.getElementById('tab-edited-videos'),
  tabRawVideos: document.getElementById('tab-raw-videos'),
  panelPhotos: document.getElementById('panel-photos'),
  panelVideos: document.getElementById('panel-videos'),
  videosTitle: document.getElementById('videos-title'),
  videosGrid: document.getElementById('videos-grid'),
  videosLoadMoreWrap: document.getElementById('videos-load-more-wrap'),
  btnVideosLoadMore: document.getElementById('btn-videos-load-more'),
  videosEmpty: document.getElementById('videos-empty'),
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
  btnSelectMode: document.getElementById('btn-select-mode'),
  btnSelectAll: document.getElementById('btn-select-all'),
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
  selectionBar: document.getElementById('selection-bar'),
  selectionCount: document.getElementById('selection-count'),
  btnBatchShare: document.getElementById('btn-batch-share'),
  btnBatchZip: document.getElementById('btn-batch-zip'),
  btnBatchOriginals: document.getElementById('btn-batch-originals'),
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
  videoModal: document.getElementById('video-modal'),
  videoIframe: document.getElementById('video-iframe'),
  videoMeta: document.getElementById('video-meta'),
  videoDownload: document.getElementById('video-download'),
  videoClose: document.getElementById('video-close'),
  originalsModal: document.getElementById('originals-modal'),
  originalsList: document.getElementById('originals-list'),
  btnOriginalsSeq: document.getElementById('btn-originals-seq'),
  btnOriginalsClose: document.getElementById('btn-originals-close'),
  btnOpenHelp: document.getElementById('btn-open-help'),
  tutorialModal: document.getElementById('tutorial-modal'),
  tutorialTitle: document.getElementById('tutorial-title'),
  tutorialSubtitle: document.getElementById('tutorial-subtitle'),
  tutorialCountdown: document.getElementById('tutorial-countdown'),
  tutorialClose: document.getElementById('tutorial-close'),
  tutorialCta: document.getElementById('tutorial-cta'),
  toast: document.getElementById('toast')
};

const state = {
  activeEvent: null,
  allPhotos: [],
  displayedItems: [],
  visibleCount: PAGE_SIZE,
  videos: { edited: [], raw: [] },
  activeTab: 'photos',
  visibleVideosCount: PAGE_SIZE,
  selectMode: false,
  selectedIds: new Set(),
  canShareFiles: false,
  lastQueryDescriptor: null,
  showAllMode: false,
  isAnalyzing: false,
  lightboxIndex: -1,
  lastFocused: null,
  thumbUrl: '',
  cameraStream: null,
  toastTimer: null,
  seqTimer: null,
  tutorialLocked: false,
  tutorialCountdownTimer: null,
  idleTimer: null,
  idleHelpShown: false,
  lastActivityTs: 0
};

init();

async function init() {
  el.siteTitle.textContent = CONFIG.siteTitle;
  el.siteSubtitle.textContent = CONFIG.siteSubtitle;

  el.precisionSlider.min = String(CONFIG.minThreshold);
  el.precisionSlider.max = String(CONFIG.maxThreshold);
  el.precisionSlider.value = String(CONFIG.defaultThreshold);
  updatePrecisionLabel(CONFIG.defaultThreshold);

  try {
    state.canShareFiles = typeof navigator.canShare === 'function'
      && navigator.canShare({ files: [new File([''], 't.webp', { type: 'image/webp' })] });
  } catch {
    state.canShareFiles = false;
  }
  el.btnBatchShare.hidden = !state.canShareFiles;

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
    const totalVids = (ev.editedVideoCount || 0) + (ev.rawVideoCount || 0);
    if (totalVids > 0) metaParts.push(`${totalVids} vídeos`);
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

  el.mediaTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.media-tab');
    if (btn && btn.dataset.tab) switchTab(btn.dataset.tab);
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

  el.btnSelectMode.addEventListener('click', () => toggleSelectMode());
  el.btnSelectAll.addEventListener('click', toggleSelectAll);

  el.btnShowAll.addEventListener('click', () => {
    state.showAllMode = !state.showAllMode;
    renderCurrentView();
  });

  el.btnLoadMore.addEventListener('click', appendMoreCards);
  el.btnVideosLoadMore.addEventListener('click', appendMoreVideos);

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

  el.btnBatchZip.addEventListener('click', downloadSelectedZip);
  el.btnBatchShare.addEventListener('click', shareSelectedToGallery);
  el.btnBatchOriginals.addEventListener('click', openOriginalsModal);
  el.btnOriginalsClose.addEventListener('click', closeOriginalsModal);
  el.btnOriginalsSeq.addEventListener('click', downloadOriginalsSequentially);
  el.originalsModal.addEventListener('click', (e) => {
    if (e.target === el.originalsModal) closeOriginalsModal();
  });

  el.btnOpenHelp.addEventListener('click', () => openTutorialModal('manual'));
  el.tutorialClose.addEventListener('click', closeTutorialModal);
  el.tutorialCta.addEventListener('click', closeTutorialModal);
  el.tutorialModal.addEventListener('click', (e) => {
    if (e.target === el.tutorialModal && !state.tutorialLocked) closeTutorialModal();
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

  el.videoClose.addEventListener('click', closeVideoModal);
  el.videoModal.addEventListener('click', (e) => {
    if (e.target.dataset.videoClose === 'true') closeVideoModal();
  });
  el.videoDownload.addEventListener('click', () => {
    showToast('Baixando vídeo original do Drive...');
  });

  document.addEventListener('keydown', (e) => {
    if (!el.lightbox.hidden) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    } else if (!el.videoModal.hidden && e.key === 'Escape') {
      closeVideoModal();
    } else if (!el.originalsModal.hidden && e.key === 'Escape') {
      closeOriginalsModal();
    } else if (!el.cameraModal.hidden && e.key === 'Escape') {
      closeCameraModal();
    } else if (!el.tutorialModal.hidden && e.key === 'Escape') {
      closeTutorialModal();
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

  const videosPromise = eventObj.videosPath
    ? fetch(eventObj.videosPath, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    : Promise.resolve(null);

  try {
    const [indexRes, videosData] = await Promise.all([
      fetch(eventObj.indexPath, { cache: 'no-cache' }),
      videosPromise
    ]);

    if (!indexRes.ok) throw new Error('Falha ao carregar índice');
    const data = await indexRes.json();
    state.allPhotos = Array.isArray(data.photos) ? data.photos : [];

    if (videosData) {
      state.videos.edited = Array.isArray(videosData.edited) ? videosData.edited : [];
      state.videos.raw = Array.isArray(videosData.raw) ? videosData.raw : [];
    }

    updateStatsAndTabs();
    el.btnShowAll.hidden = true;
    renderCurrentView();
    initTutorialAndIdle();
  } catch {
    el.indexStats.textContent = 'Erro ao carregar álbum';
    showToast('Não foi possível carregar o índice de fotos.');
  }
}

function updateStatsAndTabs() {
  const pCount = state.allPhotos.length;
  const eCount = state.videos.edited.length;
  const rCount = state.videos.raw.length;

  const parts = [`${pCount} fotos`];
  if (eCount > 0) parts.push(`${eCount} vídeos editados`);
  if (rCount > 0) parts.push(`${rCount} vídeos sem edição`);
  el.indexStats.textContent = pCount + eCount + rCount > 0 ? parts.join(' · ') : 'Álbum vazio';

  el.tabPhotos.textContent = `Fotos (${pCount})`;
  el.tabEditedVideos.textContent = `Vídeos Editados (${eCount})`;
  el.tabRawVideos.textContent = `Vídeos Sem Edição (${rCount})`;
  el.tabEditedVideos.hidden = eCount === 0;
  el.tabRawVideos.hidden = rCount === 0;
  el.mediaTabs.hidden = eCount === 0 && rCount === 0;
}

function switchTab(tab) {
  state.activeTab = tab;
  for (const btn of el.mediaTabs.querySelectorAll('.media-tab')) {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  }

  const isPhotos = tab === 'photos';
  el.panelPhotos.hidden = !isPhotos;
  el.panelVideos.hidden = isPhotos;

  if (!isPhotos) {
    if (state.selectMode) toggleSelectMode(false);
    renderVideosTab(tab);
  }
}

function renderVideosTab(tab) {
  const isEdited = tab === 'edited';
  const list = isEdited ? state.videos.edited : state.videos.raw;
  el.videosTitle.textContent = isEdited
    ? `Vídeos Editados (${list.length})`
    : `Vídeos Sem Edição (${list.length})`;

  el.videosGrid.innerHTML = '';
  el.videosGrid.classList.toggle('featured', isEdited);
  el.videosLoadMoreWrap.hidden = true;

  if (list.length === 0) {
    el.videosEmpty.hidden = false;
    return;
  }

  el.videosEmpty.hidden = true;
  state.visibleVideosCount = isEdited ? list.length : PAGE_SIZE;
  appendVideoRange(list, 0, Math.min(state.visibleVideosCount, list.length));
  updateVideosLoadMore(list.length);
}

function appendMoreVideos() {
  const list = state.activeTab === 'edited' ? state.videos.edited : state.videos.raw;
  const start = state.visibleVideosCount;
  state.visibleVideosCount = Math.min(list.length, state.visibleVideosCount + PAGE_SIZE);
  appendVideoRange(list, start, state.visibleVideosCount);
  updateVideosLoadMore(list.length);
}

function appendVideoRange(list, start, end) {
  const frag = document.createDocumentFragment();
  for (let i = start; i < end; i++) {
    frag.appendChild(createVideoCard(list[i]));
  }
  el.videosGrid.appendChild(frag);
}

function createVideoCard(video) {
  const card = document.createElement('article');
  card.className = 'video-card';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'video-thumb-wrap';
  playBtn.setAttribute('aria-label', `Assistir ${video.title || video.name}`);
  playBtn.addEventListener('click', () => openVideoModal(video));

  if (video.thumbnailUrl) {
    const img = document.createElement('img');
    img.src = video.thumbnailUrl;
    img.alt = video.title || video.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => { img.hidden = true; });
    playBtn.appendChild(img);
  }

  const playBadge = document.createElement('span');
  playBadge.className = 'video-play-badge';
  playBadge.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
  playBtn.appendChild(playBadge);
  card.appendChild(playBtn);

  const foot = document.createElement('div');
  foot.className = 'video-card-foot';

  const info = document.createElement('div');
  info.className = 'video-info';
  const title = document.createElement('p');
  title.className = 'video-title';
  title.textContent = video.title || video.name;
  info.appendChild(title);

  if (video.size) {
    const sz = document.createElement('span');
    sz.className = 'video-size';
    sz.textContent = `${(video.size / 1048576).toFixed(1)} MB`;
    info.appendChild(sz);
  }

  const dl = document.createElement('a');
  dl.className = 'video-dl-btn';
  dl.href = video.downloadUrl;
  dl.target = '_blank';
  dl.rel = 'noopener';
  dl.title = 'Baixar vídeo em qualidade máxima';
  dl.setAttribute('aria-label', `Baixar ${video.name}`);
  dl.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  dl.addEventListener('click', () => showToast('Baixando vídeo original do Drive...'));

  foot.append(info, dl);
  card.appendChild(foot);
  return card;
}

function updateVideosLoadMore(total) {
  const shown = Math.min(state.visibleVideosCount, total);
  if (shown >= total) {
    el.videosLoadMoreWrap.hidden = true;
    return;
  }
  el.btnVideosLoadMore.textContent = `Carregar mais vídeos (${shown} de ${total})`;
  el.videosLoadMoreWrap.hidden = false;
}

function openVideoModal(video) {
  stopIdleTimer();
  state.lastFocused = document.activeElement;
  el.videoIframe.src = video.previewUrl;
  el.videoMeta.textContent = video.title || video.name;
  el.videoDownload.href = video.downloadUrl;
  el.videoModal.hidden = false;
  document.body.classList.add('modal-open');
  el.videoClose.focus({ preventScroll: true });
}

function closeVideoModal() {
  el.videoModal.hidden = true;
  el.videoIframe.src = 'about:blank';
  document.body.classList.remove('modal-open');
  if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
    state.lastFocused.focus({ preventScroll: true });
  }
  state.lastFocused = null;
  resumeIdleWatcherIfReady();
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
    stopIdleTimer();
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
  resumeIdleWatcherIfReady();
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
  stopIdleTimer();
  el.btnCamera.disabled = true;
  el.btnGallery.disabled = true;
  if (state.selectMode) toggleSelectMode(false);

  if (state.thumbUrl) URL.revokeObjectURL(state.thumbUrl);
  state.thumbUrl = URL.createObjectURL(source);
  el.queryThumb.src = state.thumbUrl;
  el.queryPanel.hidden = false;
  el.queryMessage.textContent = 'Analisando rosto na foto...';

  el.galleryGrid.innerHTML = '';
  el.loadMoreWrap.hidden = true;
  el.emptyState.hidden = true;
  el.btnShowAll.hidden = true;
  el.btnSelectMode.hidden = true;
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
    resumeIdleWatcherIfReady();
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
  if (state.selectMode) syncSelectedWithDisplayed();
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
  el.btnSelectMode.hidden = items.length === 0;
  if (items.length === 0 && state.selectMode) toggleSelectMode(false);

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
  updateSelectionUI();
}

function appendMoreCards() {
  const start = state.visibleCount;
  state.visibleCount = Math.min(state.displayedItems.length, state.visibleCount + PAGE_SIZE);
  appendRange(start, state.visibleCount);
  updateLoadMoreButton();
  updateSelectionUI();
}

function appendRange(start, end) {
  const frag = document.createDocumentFragment();
  for (let index = start; index < end; index++) {
    frag.appendChild(createPhotoCard(state.displayedItems[index], index));
  }
  el.galleryGrid.appendChild(frag);
}

function getPhotoKey(photo) {
  return photo.id || photo.file;
}

function createPhotoCard(item, index) {
  const key = getPhotoKey(item.photo);
  const isSelected = state.selectedIds.has(key);

  const card = document.createElement('article');
  card.className = `photo-card${isSelected ? ' selected' : ''}`;
  card.dataset.key = key;

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'photo-open';
  openBtn.setAttribute('aria-label', `Abrir foto ${item.photo.name || index + 1}`);
  openBtn.addEventListener('click', () => {
    if (state.selectMode) {
      toggleCardSelection(key);
    } else {
      openLightbox(index);
    }
  });

  const img = document.createElement('img');
  img.src = item.photo.file;
  img.alt = item.photo.name || `Foto ${index + 1}`;
  img.loading = 'lazy';
  img.decoding = 'async';
  openBtn.appendChild(img);
  card.appendChild(openBtn);

  const check = document.createElement('span');
  check.className = 'select-check';
  check.textContent = isSelected ? '✓' : '';
  check.setAttribute('aria-hidden', 'true');
  card.appendChild(check);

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

function toggleSelectMode(force) {
  const next = typeof force === 'boolean' ? force : !state.selectMode;
  state.selectMode = next;
  if (!next) state.selectedIds.clear();

  el.galleryGrid.classList.toggle('selectable', next);
  el.btnSelectMode.textContent = next ? 'Cancelar' : 'Selecionar';
  el.btnSelectAll.hidden = !next || state.displayedItems.length === 0;
  updateSelectionUI();
}

function toggleCardSelection(key) {
  if (state.selectedIds.has(key)) state.selectedIds.delete(key);
  else state.selectedIds.add(key);
  updateSelectionUI();
}

function toggleSelectAll() {
  const total = state.displayedItems.length;
  if (total === 0) return;

  const allSelected = state.selectedIds.size === total;
  state.selectedIds.clear();
  if (!allSelected) {
    for (const item of state.displayedItems) {
      state.selectedIds.add(getPhotoKey(item.photo));
    }
  }
  updateSelectionUI();
}

function syncSelectedWithDisplayed() {
  const valid = new Set(state.displayedItems.map((item) => getPhotoKey(item.photo)));
  for (const k of Array.from(state.selectedIds)) {
    if (!valid.has(k)) state.selectedIds.delete(k);
  }
}

function updateSelectionUI() {
  for (const card of el.galleryGrid.querySelectorAll('.photo-card')) {
    const key = card.dataset.key;
    const sel = state.selectedIds.has(key);
    card.classList.toggle('selected', sel);
    const check = card.querySelector('.select-check');
    if (check) check.textContent = sel ? '✓' : '';
  }

  const count = state.selectedIds.size;
  const total = state.displayedItems.length;
  el.btnSelectAll.textContent = count > 0 && count === total ? 'Desmarcar todas' : 'Selecionar todas';
  el.selectionCount.textContent = `${count} ${count === 1 ? 'foto selecionada' : 'fotos selecionadas'}`;

  const showBar = state.selectMode && count > 0;
  el.selectionBar.hidden = !showBar;
  document.body.classList.toggle('has-selection-bar', showBar);
}

function getSelectedItems() {
  return state.displayedItems.filter((item) => state.selectedIds.has(getPhotoKey(item.photo)));
}

async function downloadSelectedZip() {
  const items = getSelectedItems();
  if (items.length === 0) return;
  if (!window.JSZip) {
    showToast('Compactador ainda carregando. Tente em 2 segundos.');
    return;
  }

  el.btnBatchZip.disabled = true;
  const zip = new window.JSZip();
  let done = 0;

  try {
    const queue = items.slice();
    const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length > 0) {
        const { photo } = queue.shift();
        const res = await fetch(photo.file);
        if (!res.ok) throw new Error(`Falha ao baixar ${photo.name}`);
        const blob = await res.blob();
        const stem = (photo.name || photo.id || 'foto').replace(/\.[^.]+$/, '');
        zip.file(`${stem}.webp`, blob);
        done += 1;
        el.btnBatchZip.textContent = `Compactando (${done}/${items.length})...`;
      }
    });

    await Promise.all(workers);
    el.btnBatchZip.textContent = 'Gerando ZIP...';
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `essencel-${state.activeEvent?.slug || 'evento'}-fotos.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(`${items.length} foto(s) baixadas em ZIP (HD 1400px)!`);
  } catch {
    showToast('Erro ao gerar ZIP. Tente com menos fotos ou use Originais.');
  } finally {
    el.btnBatchZip.disabled = false;
    el.btnBatchZip.textContent = 'Baixar ZIP (HD)';
  }
}

async function shareSelectedToGallery() {
  const items = getSelectedItems();
  if (items.length === 0) return;
  if (items.length > 20) {
    showToast('Selecione até 20 fotos para salvar direto ou use "Baixar ZIP (HD)".');
    return;
  }

  el.btnBatchShare.disabled = true;
  el.btnBatchShare.textContent = 'Preparando...';
  try {
    const files = await Promise.all(items.map(async ({ photo }) => {
      const res = await fetch(photo.file);
      const blob = await res.blob();
      const stem = (photo.name || photo.id || 'foto').replace(/\.[^.]+$/, '');
      return new File([blob], `${stem}.webp`, { type: blob.type || 'image/webp' });
    }));
    await navigator.share({
      files,
      title: state.activeEvent?.title || 'Fotos Essencel'
    });
  } catch (err) {
    if (err?.name !== 'AbortError') {
      showToast('Seu navegador não permitiu salvar o lote. Use "Baixar ZIP (HD)".');
    }
  } finally {
    el.btnBatchShare.disabled = false;
    el.btnBatchShare.textContent = 'Salvar na Galeria';
  }
}

function openOriginalsModal() {
  const items = getSelectedItems();
  if (items.length === 0) return;

  stopIdleTimer();
  state.lastFocused = document.activeElement;
  el.originalsList.innerHTML = '';
  const frag = document.createDocumentFragment();

  items.forEach(({ photo }, idx) => {
    const row = document.createElement('a');
    row.className = 'original-row';
    configureDownloadLink(row, photo);

    const name = document.createElement('span');
    name.textContent = `${idx + 1}. ${photo.name || photo.id || 'Foto'}`;
    const status = document.createElement('strong');
    status.textContent = 'Baixar';
    row.append(name, status);

    row.addEventListener('click', () => {
      row.classList.add('done');
      status.textContent = 'Baixado ✓';
    });
    frag.appendChild(row);
  });

  el.originalsList.appendChild(frag);
  el.originalsModal.hidden = false;
  document.body.classList.add('modal-open');
}

function closeOriginalsModal() {
  clearInterval(state.seqTimer);
  state.seqTimer = null;
  el.originalsModal.hidden = true;
  document.body.classList.remove('modal-open');
  if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
    state.lastFocused.focus({ preventScroll: true });
  }
  state.lastFocused = null;
  resumeIdleWatcherIfReady();
}

function downloadOriginalsSequentially() {
  clearInterval(state.seqTimer);
  const rows = Array.from(el.originalsList.querySelectorAll('.original-row:not(.done)'));
  if (rows.length === 0) {
    showToast('Todas as fotos da lista já foram iniciadas.');
    return;
  }

  let idx = 0;
  const triggerNext = () => {
    if (idx >= rows.length || el.originalsModal.hidden) {
      clearInterval(state.seqTimer);
      state.seqTimer = null;
      return;
    }
    rows[idx].click();
    idx += 1;
  };
  triggerNext();
  state.seqTimer = setInterval(triggerNext, 450);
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
  stopIdleTimer();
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
  resumeIdleWatcherIfReady();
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
  if (state.selectMode) toggleSelectMode(false);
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

function initTutorialAndIdle() {
  let seen = false;
  try {
    seen = Boolean(localStorage.getItem(CONFIG.tutorialStorageKey));
  } catch {
    seen = false;
  }

  const events = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'input', 'change'];
  for (const evtName of events) {
    window.addEventListener(evtName, onUserActivity, { passive: true });
  }

  if (!seen) {
    openTutorialModal('first-visit');
  } else {
    resetIdleTimer();
  }
}

function hasAnyModalOpen() {
  return !el.lightbox.hidden
    || !el.videoModal.hidden
    || !el.cameraModal.hidden
    || !el.originalsModal.hidden
    || !el.tutorialModal.hidden
    || !el.pinGate.hidden;
}

function onUserActivity() {
  const now = Date.now();
  if (now - state.lastActivityTs < 400) return;
  state.lastActivityTs = now;
  if (!state.idleHelpShown && !hasAnyModalOpen() && !state.isAnalyzing) {
    resetIdleTimer();
  }
}

function stopIdleTimer() {
  clearTimeout(state.idleTimer);
  state.idleTimer = null;
}

function resetIdleTimer() {
  stopIdleTimer();
  if (state.idleHelpShown || hasAnyModalOpen() || state.isAnalyzing) return;
  state.idleTimer = setTimeout(() => {
    if (!state.idleHelpShown && !hasAnyModalOpen() && !state.isAnalyzing) {
      state.idleHelpShown = true;
      openTutorialModal('idle');
    }
  }, CONFIG.tutorialIdleMs);
}

function resumeIdleWatcherIfReady() {
  if (!state.idleHelpShown && !hasAnyModalOpen() && !state.isAnalyzing) {
    resetIdleTimer();
  }
}

function openTutorialModal(mode) {
  stopIdleTimer();
  clearInterval(state.tutorialCountdownTimer);
  state.tutorialCountdownTimer = null;
  state.lastFocused = document.activeElement;

  const isIdle = mode === 'idle';
  el.tutorialTitle.textContent = isIdle ? 'Em dúvida?' : 'Como encontrar suas fotos';
  el.tutorialSubtitle.textContent = isIdle
    ? 'Veja em 9 segundos como encontrar e baixar as fotos em qualidade máxima.'
    : 'Veja em 9 segundos como buscar e baixar suas fotos.';

  el.tutorialModal.classList.remove('is-open');
  void el.tutorialModal.offsetWidth;
  el.tutorialModal.hidden = false;
  el.tutorialModal.classList.add('is-open');
  document.body.classList.add('modal-open');

  if (mode === 'first-visit') {
    state.tutorialLocked = true;
    let remaining = Math.ceil(CONFIG.tutorialFirstVisitDelayMs / 1000);
    el.tutorialClose.hidden = true;
    el.tutorialCta.hidden = true;
    el.tutorialCountdown.textContent = `${remaining}s`;
    el.tutorialCountdown.hidden = false;

    state.tutorialCountdownTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(state.tutorialCountdownTimer);
        state.tutorialCountdownTimer = null;
        unlockTutorialClose();
      } else {
        el.tutorialCountdown.textContent = `${remaining}s`;
      }
    }, 1000);
  } else {
    unlockTutorialClose();
  }
}

function unlockTutorialClose() {
  state.tutorialLocked = false;
  el.tutorialCountdown.hidden = true;
  el.tutorialClose.hidden = false;
  el.tutorialCta.hidden = false;
  el.tutorialClose.focus({ preventScroll: true });
}

function closeTutorialModal() {
  if (state.tutorialLocked) return;
  clearInterval(state.tutorialCountdownTimer);
  state.tutorialCountdownTimer = null;
  el.tutorialModal.classList.remove('is-open');
  el.tutorialModal.hidden = true;
  document.body.classList.remove('modal-open');

  try {
    localStorage.setItem(CONFIG.tutorialStorageKey, '1');
  } catch {
    // ignore storage errors
  }

  if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
    state.lastFocused.focus({ preventScroll: true });
  }
  state.lastFocused = null;
  resumeIdleWatcherIfReady();
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  el.toast.textContent = message;
  el.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2600);
}

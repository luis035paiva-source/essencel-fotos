import { CONFIG } from '../js/config.js';
import { loadModels, loadImage, extractAllFaces, roundDescriptor } from '../js/face-engine.js';

const el = {
  catalogList: document.getElementById('catalog-list'),
  catalogEmpty: document.getElementById('catalog-empty'),
  btnSaveCatalogGh: document.getElementById('btn-save-catalog-gh'),
  evTitle: document.getElementById('ev-title'),
  evSlug: document.getElementById('ev-slug'),
  evDate: document.getElementById('ev-date'),
  evPin: document.getElementById('ev-pin'),
  evSubtitle: document.getElementById('ev-subtitle'),
  evListed: document.getElementById('ev-listed'),
  cfgMaxWidth: document.getElementById('cfg-max-width'),
  cfgQuality: document.getElementById('cfg-quality'),
  cfgConfidence: document.getElementById('cfg-confidence'),
  btnPickFolder: document.getElementById('btn-pick-folder'),
  btnPickFiles: document.getElementById('btn-pick-files'),
  inputFolder: document.getElementById('input-folder'),
  inputFiles: document.getElementById('input-files'),
  filesSummary: document.getElementById('files-summary'),
  driveFolderUrl: document.getElementById('drive-folder-url'),
  driveApiKey: document.getElementById('drive-api-key'),
  btnFetchDrive: document.getElementById('btn-fetch-drive'),
  inputDriveMap: document.getElementById('input-drive-map'),
  driveMapStatus: document.getElementById('drive-map-status'),
  driveEditedVideosUrl: document.getElementById('drive-edited-videos-url'),
  driveRawVideosUrl: document.getElementById('drive-raw-videos-url'),
  btnFetchVideos: document.getElementById('btn-fetch-videos'),
  videosFetchStatus: document.getElementById('videos-fetch-status'),
  btnProcess: document.getElementById('btn-process'),
  statStatus: document.getElementById('stat-status'),
  statProgress: document.getElementById('stat-progress'),
  statFaces: document.getElementById('stat-faces'),
  statSize: document.getElementById('stat-size'),
  progressBar: document.getElementById('progress-bar'),
  ghOwner: document.getElementById('gh-owner'),
  ghRepo: document.getElementById('gh-repo'),
  ghBranch: document.getElementById('gh-branch'),
  ghToken: document.getElementById('gh-token'),
  btnPublishGh: document.getElementById('btn-publish-gh'),
  btnClearToken: document.getElementById('btn-clear-token'),
  btnSaveDir: document.getElementById('btn-save-dir'),
  btnDownloadZip: document.getElementById('btn-download-zip'),
  publishedLinkBox: document.getElementById('published-link-box'),
  publishedLink: document.getElementById('published-link'),
  btnCopyPublished: document.getElementById('btn-copy-published'),
  log: document.getElementById('log'),
  toast: document.getElementById('toast')
};

const state = {
  catalogEvents: [],
  catalogDirty: false,
  slugManual: false,
  sourceFiles: [],
  driveMap: new Map(),
  videosData: null,
  processed: null,
  busy: false,
  toastTimer: null
};

init();

function init() {
  el.evDate.value = new Date().toISOString().slice(0, 10);
  el.evSubtitle.value = CONFIG.eventSubtitle;
  el.cfgMaxWidth.value = String(CONFIG.previewMaxWidth);
  el.cfgQuality.value = String(CONFIG.previewQuality);
  el.cfgConfidence.value = String(CONFIG.minConfidence);

  el.ghOwner.value = CONFIG.githubOwner;
  el.ghRepo.value = CONFIG.githubRepo;
  el.ghBranch.value = CONFIG.githubBranch;
  el.ghToken.value = localStorage.getItem('admin_gh_pat') || '';
  el.driveApiKey.value = localStorage.getItem('admin_drive_api_key') || '';

  if (typeof window.showDirectoryPicker !== 'function') {
    el.btnSaveDir.hidden = true;
  }

  bindEvents();
  loadCatalog();
}

function bindEvents() {
  el.evTitle.addEventListener('input', () => {
    if (!state.slugManual) {
      el.evSlug.value = slugify(el.evTitle.value);
    }
    updateProcessButton();
  });

  el.evSlug.addEventListener('input', () => {
    state.slugManual = el.evSlug.value.trim().length > 0;
    el.evSlug.value = el.evSlug.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '');
    updateProcessButton();
  });

  el.evSlug.addEventListener('blur', () => {
    el.evSlug.value = slugify(el.evSlug.value);
    updateProcessButton();
  });

  el.btnPickFolder.addEventListener('click', () => el.inputFolder.click());
  el.btnPickFiles.addEventListener('click', () => el.inputFiles.click());
  el.inputFolder.addEventListener('change', (e) => {
    onFilesPicked(e.target.files);
    e.target.value = '';
  });
  el.inputFiles.addEventListener('change', (e) => {
    onFilesPicked(e.target.files);
    e.target.value = '';
  });

  el.driveApiKey.addEventListener('change', () => {
    localStorage.setItem('admin_drive_api_key', el.driveApiKey.value.trim());
  });

  el.ghToken.addEventListener('change', () => {
    const val = el.ghToken.value.trim();
    if (val) localStorage.setItem('admin_gh_pat', val);
  });

  el.btnClearToken.addEventListener('click', () => {
    localStorage.removeItem('admin_gh_pat');
    el.ghToken.value = '';
    showToast('Token removido deste navegador.');
  });

  el.btnFetchDrive.addEventListener('click', fetchDriveFolderIds);
  el.btnFetchVideos.addEventListener('click', fetchDriveVideos);
  el.inputDriveMap.addEventListener('change', onDriveMapFile);

  el.btnProcess.addEventListener('click', processPhotos);
  el.btnPublishGh.addEventListener('click', publishProcessedEventToGitHub);
  el.btnSaveCatalogGh.addEventListener('click', saveCatalogOnlyToGitHub);
  el.btnSaveDir.addEventListener('click', saveToLocalDirectory);
  el.btnDownloadZip.addEventListener('click', downloadZipArchive);

  el.btnCopyPublished.addEventListener('click', () => {
    copyText(el.publishedLink.href);
  });
}

async function loadCatalog() {
  try {
    const res = await fetch(`../${CONFIG.eventsCatalogPath}`, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Catálogo não encontrado');
    const data = await res.json();
    state.catalogEvents = Array.isArray(data.events) ? data.events : [];
  } catch {
    state.catalogEvents = [];
  }
  renderCatalog();
}

function renderCatalog() {
  el.catalogList.innerHTML = '';
  el.btnSaveCatalogGh.hidden = !state.catalogDirty;

  if (state.catalogEvents.length === 0) {
    el.catalogEmpty.hidden = false;
    return;
  }

  el.catalogEmpty.hidden = true;
  const frag = document.createDocumentFragment();

  state.catalogEvents.forEach((ev, idx) => {
    const item = document.createElement('div');
    item.className = 'catalog-item';

    const main = document.createElement('div');
    main.className = 'catalog-main';

    if (ev.cover) {
      const img = document.createElement('img');
      img.className = 'catalog-thumb';
      img.src = `../${ev.cover}`;
      img.alt = ev.title;
      main.appendChild(img);
    }

    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = ev.title;
    info.appendChild(title);

    const pill = document.createElement('span');
    pill.className = `pill ${ev.listed === false ? 'private' : ''}`;
    pill.style.marginLeft = '8px';
    pill.textContent = ev.listed === false ? 'Apenas por link' : 'Público na home';
    info.appendChild(pill);

    const meta = document.createElement('div');
    meta.className = 'catalog-meta';
    const pinTxt = ev.pin ? ` · PIN: ${ev.pin}` : '';
    meta.textContent = `?evento=${ev.slug} · ${ev.photoCount || 0} fotos${pinTxt}`;
    info.appendChild(meta);

    main.appendChild(info);
    item.appendChild(main);

    const actions = document.createElement('div');
    actions.className = 'catalog-actions';

    const url = buildEventUrl(ev.slug);

    const btnCopy = mkBtn('Copiar link', 'btn btn-secondary btn-sm', () => copyText(url));
    const linkOpen = document.createElement('a');
    linkOpen.className = 'btn btn-secondary btn-sm';
    linkOpen.href = `../?evento=${encodeURIComponent(ev.slug)}`;
    linkOpen.target = '_blank';
    linkOpen.rel = 'noopener';
    linkOpen.textContent = 'Abrir';

    const btnToggle = mkBtn(
      ev.listed === false ? 'Exibir na home' : 'Ocultar da home',
      'btn btn-secondary btn-sm',
      () => {
        ev.listed = ev.listed === false;
        state.catalogDirty = true;
        renderCatalog();
      }
    );

    const btnDelete = mkBtn('Remover', 'btn btn-danger btn-sm', () => {
      if (!confirm(`Remover "${ev.title}" do catálogo?`)) return;
      state.catalogEvents.splice(idx, 1);
      state.catalogDirty = true;
      renderCatalog();
    });

    actions.append(btnCopy, linkOpen, btnToggle, btnDelete);
    item.appendChild(actions);
    frag.appendChild(item);
  });

  el.catalogList.appendChild(frag);
}

function mkBtn(label, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function onFilesPicked(fileList) {
  state.sourceFiles = Array.from(fileList || [])
    .filter((f) => /\.(jpe?g|png|webp|bmp|heic)$/i.test(f.name) || f.type.startsWith('image/'))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  el.filesSummary.textContent = state.sourceFiles.length
    ? `${state.sourceFiles.length} foto(s) selecionada(s).`
    : 'Nenhuma imagem válida encontrada.';
  el.statProgress.textContent = `0/${state.sourceFiles.length}`;
  updateDriveMatchSummary();
  updateProcessButton();
}

function updateProcessButton() {
  const hasSlug = Boolean(el.evSlug.value.trim());
  el.btnProcess.disabled = state.busy || !hasSlug || state.sourceFiles.length === 0;
}

function extractDriveFolderId(rawInput) {
  const match = rawInput.match(/\/folders\/([a-zA-Z0-9_-]+)/) || rawInput.match(/^([a-zA-Z0-9_-]{15,})$/);
  return match ? match[1] : '';
}

async function listDriveFolderFiles(folderId, apiKey) {
  const files = [];
  let pageToken = '';
  do {
    const q = `'${folderId}' in parents and trashed = false`;
    const params = new URLSearchParams({
      q,
      fields: 'nextPageToken,files(id,name,mimeType,size)',
      pageSize: '1000',
      key: apiKey
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `HTTP ${res.status}`);
    }
    const data = await res.json();
    for (const f of data.files || []) {
      if (f.id && f.name) files.push(f);
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return files;
}

function buildVideoEntries(rawFiles, isEdited) {
  const seen = new Set();
  const out = [];
  for (const f of rawFiles) {
    const isVid = String(f.mimeType || '').startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name);
    if (!isVid) continue;
    const size = Number(f.size || 0);
    const key = `${f.name.toLowerCase()}::${size}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const title = isEdited
      ? f.name.replace(/\.[^.]+$/, '').replace(/\(\d+\)$/, '').replace(/_/g, ' ').trim() || f.name
      : f.name;
    out.push({
      id: f.id,
      name: f.name,
      title,
      size,
      previewUrl: `https://drive.google.com/file/d/${f.id}/preview`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${f.id}&sz=${isEdited ? 'w800' : 'w600'}`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${f.id}`
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return out;
}

async function fetchDriveFolderIds() {
  const folderId = extractDriveFolderId(el.driveFolderUrl.value.trim());
  const apiKey = el.driveApiKey.value.trim();

  if (!folderId) {
    showToast('Cole o link ou ID válido da pasta do Google Drive.');
    return;
  }
  if (!apiKey) {
    showToast('Informe sua Google Drive API Key ou carregue um drive-map.json.');
    return;
  }

  localStorage.setItem('admin_drive_api_key', apiKey);
  el.btnFetchDrive.disabled = true;
  el.driveMapStatus.textContent = 'Buscando arquivos na pasta do Drive...';

  try {
    const files = await listDriveFolderFiles(folderId, apiKey);
    const map = new Map();
    for (const f of files) {
      map.set(f.name.toLowerCase(), `https://drive.google.com/uc?export=download&id=${f.id}`);
    }
    state.driveMap = map;
    updateDriveMatchSummary();
    logLine(`Drive API retornou ${map.size} arquivo(s) da pasta ${folderId}.`);
  } catch (err) {
    el.driveMapStatus.textContent = `Erro ao consultar Drive: ${err.message}`;
    logLine(`Erro Drive API: ${err.message}`);
  } finally {
    el.btnFetchDrive.disabled = false;
  }
}

async function fetchDriveVideos() {
  const editedId = extractDriveFolderId(el.driveEditedVideosUrl.value.trim());
  const rawId = extractDriveFolderId(el.driveRawVideosUrl.value.trim());
  const apiKey = el.driveApiKey.value.trim();

  if (!editedId && !rawId) {
    showToast('Informe pelo menos uma pasta de vídeos do Drive.');
    return;
  }
  if (!apiKey) {
    showToast('Informe sua Google Drive API Key acima.');
    return;
  }

  localStorage.setItem('admin_drive_api_key', apiKey);
  el.btnFetchVideos.disabled = true;
  el.videosFetchStatus.textContent = 'Buscando vídeos no Drive...';

  try {
    const [editedFiles, rawFiles] = await Promise.all([
      editedId ? listDriveFolderFiles(editedId, apiKey) : Promise.resolve([]),
      rawId ? listDriveFolderFiles(rawId, apiKey) : Promise.resolve([])
    ]);
    const edited = buildVideoEntries(editedFiles, true);
    const raw = buildVideoEntries(rawFiles, false);
    state.videosData = {
      version: 1,
      generatedAt: new Date().toISOString(),
      edited,
      raw
    };
    el.videosFetchStatus.textContent = `Vídeos carregados: ${edited.length} editado(s) e ${raw.length} sem edição.`;
    logLine(`Vídeos Drive: ${edited.length} editados, ${raw.length} sem edição.`);
  } catch (err) {
    el.videosFetchStatus.textContent = `Erro ao buscar vídeos: ${err.message}`;
    logLine(`Erro Vídeos Drive: ${err.message}`);
  } finally {
    el.btnFetchVideos.disabled = false;
  }
}

async function onDriveMapFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    state.driveMap = parseDriveMap(raw);
    updateDriveMatchSummary();
    logLine(`drive-map.json carregado (${state.driveMap.size} entradas).`);
  } catch (err) {
    el.driveMapStatus.textContent = `Erro ao ler JSON: ${err.message}`;
  }
}

function parseDriveMap(raw) {
  const map = new Map();
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.files) ? raw.files : null;
  if (list) {
    for (const item of list) {
      const name = item?.name || item?.Name;
      const id = item?.id || item?.ID;
      const url = item?.downloadUrl || (id ? `https://drive.google.com/uc?export=download&id=${id}` : '');
      if (name && url) map.set(name.toLowerCase(), url);
    }
  } else if (raw && typeof raw === 'object') {
    for (const [name, val] of Object.entries(raw)) {
      const url = typeof val === 'string'
        ? (val.startsWith('http') ? val : `https://drive.google.com/uc?export=download&id=${val}`)
        : (val?.downloadUrl || (val?.id ? `https://drive.google.com/uc?export=download&id=${val.id}` : ''));
      if (url) map.set(name.toLowerCase(), url);
    }
  }
  return map;
}

function updateDriveMatchSummary() {
  if (state.driveMap.size === 0) {
    el.driveMapStatus.textContent = 'Sem mapa do Drive (download usará os previews WebP caso não informe os IDs).';
    return;
  }
  if (state.sourceFiles.length === 0) {
    el.driveMapStatus.textContent = `Mapa pronto com ${state.driveMap.size} arquivo(s) do Drive.`;
    return;
  }
  let matched = 0;
  for (const f of state.sourceFiles) {
    if (state.driveMap.has(f.name.toLowerCase())) matched++;
  }
  el.driveMapStatus.textContent = `${matched} de ${state.sourceFiles.length} fotos selecionadas vinculadas ao original no Drive.`;
}

async function processPhotos() {
  const slug = slugify(el.evSlug.value);
  const title = el.evTitle.value.trim() || slug;
  if (!slug || state.sourceFiles.length === 0 || state.busy) return;

  state.busy = true;
  state.processed = null;
  el.publishedLinkBox.hidden = true;
  el.btnProcess.disabled = true;
  el.btnPublishGh.disabled = true;
  el.btnSaveDir.disabled = true;
  el.btnDownloadZip.disabled = true;
  el.log.textContent = '';

  const maxWidth = Number(el.cfgMaxWidth.value) || CONFIG.previewMaxWidth;
  const quality = Number(el.cfgQuality.value) || CONFIG.previewQuality;
  const minConfidence = Number(el.cfgConfidence.value) || CONFIG.minConfidence;

  const usedStems = new Set();
  const webpOutputs = [];
  const photos = [];
  let totalFaces = 0;
  let totalWebpBytes = 0;
  const startedAt = performance.now();

  try {
    el.statStatus.textContent = 'Carregando modelos de IA...';
    await loadModels((msg) => { el.statStatus.textContent = msg; });
    logLine(`Processando "${title}" (${slug})...`);

    for (let i = 0; i < state.sourceFiles.length; i++) {
      const file = state.sourceFiles[i];
      const stem = uniqueStem(file.name, usedStems);
      const webpName = `${stem}.webp`;
      const relPath = `events/${slug}/photos/${webpName}`;

      el.statStatus.textContent = `Processando ${file.name}...`;
      const img = await loadImage(file);
      const webpBlob = await createWebpPreview(img, maxWidth, quality);
      totalWebpBytes += webpBlob.size;

      const det = await extractAllFaces(img, { minConfidence });
      const faces = det.faces.map((f) => ({
        box: f.box,
        score: f.score,
        descriptor: roundDescriptor(f.descriptor)
      }));
      totalFaces += faces.length;

      const downloadUrl = state.driveMap.get(file.name.toLowerCase()) || '';

      webpOutputs.push({ name: webpName, path: relPath, blob: webpBlob });
      photos.push({
        id: stem,
        name: file.name,
        file: relPath,
        downloadUrl,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        faces
      });

      const done = i + 1;
      el.progressBar.value = Math.round((done / state.sourceFiles.length) * 100);
      el.statProgress.textContent = `${done}/${state.sourceFiles.length}`;
      el.statFaces.textContent = String(totalFaces);
      el.statSize.textContent = `${(totalWebpBytes / 1048576).toFixed(1)} MB`;
      logLine(`[${done}/${state.sourceFiles.length}] ${file.name} -> ${webpName} (${faces.length} rosto(s))`);
    }

    const indexData = {
      version: 1,
      event: title,
      generatedAt: new Date().toISOString(),
      model: '@vladmandic/face-api@1.7.15',
      photos
    };

    const hasVideos = Boolean(state.videosData && (state.videosData.edited.length || state.videosData.raw.length));
    const catalogEntry = {
      slug,
      title,
      subtitle: el.evSubtitle.value.trim() || CONFIG.eventSubtitle,
      date: el.evDate.value || '',
      pin: el.evPin.value.trim(),
      listed: el.evListed.checked,
      cover: webpOutputs[0]?.path || '',
      photoCount: photos.length,
      indexPath: `events/${slug}/faces-index.json`,
      ...(hasVideos ? {
        videosPath: `events/${slug}/videos.json`,
        editedVideoCount: state.videosData.edited.length,
        rawVideoCount: state.videosData.raw.length
      } : {})
    };

    state.processed = { slug, indexData, videosData: hasVideos ? state.videosData : null, webpOutputs, catalogEntry };
    const secs = ((performance.now() - startedAt) / 1000).toFixed(1);
    el.statStatus.textContent = `Pronto para publicar (${secs}s)`;
    logLine(`Concluído: ${photos.length} fotos, ${totalFaces} rostos (${(totalWebpBytes / 1048576).toFixed(1)} MB WebP).`);

    el.btnPublishGh.disabled = false;
    el.btnSaveDir.disabled = false;
    el.btnDownloadZip.disabled = false;
  } catch (err) {
    el.statStatus.textContent = 'Erro no processamento';
    logLine(`ERRO: ${err.message}`);
  } finally {
    state.busy = false;
    updateProcessButton();
  }
}

function buildUpdatedCatalog(entry) {
  const next = state.catalogEvents.filter((ev) => ev.slug !== entry.slug);
  next.unshift(entry);
  return next;
}

async function publishProcessedEventToGitHub() {
  if (!state.processed || state.busy) return;
  const { slug, indexData, videosData, webpOutputs, catalogEntry } = state.processed;
  const nextCatalog = buildUpdatedCatalog(catalogEntry);

  const filesToCommit = [
    ...webpOutputs.map((w) => ({ path: w.path, content: w.blob })),
    { path: `events/${slug}/faces-index.json`, content: JSON.stringify(indexData) },
    ...(videosData ? [{ path: `events/${slug}/videos.json`, content: JSON.stringify(videosData, null, 2) + '\n' }] : []),
    { path: CONFIG.eventsCatalogPath, content: JSON.stringify({ version: 1, events: nextCatalog }, null, 2) + '\n' }
  ];

  const ok = await pushCommitToGitHub(filesToCommit, `Adicionar evento ${catalogEntry.title}`);
  if (ok) {
    state.catalogEvents = nextCatalog;
    state.catalogDirty = false;
    renderCatalog();
    const url = buildEventUrl(slug);
    el.publishedLink.href = url;
    el.publishedLink.textContent = url;
    el.publishedLinkBox.hidden = false;
  }
}

async function saveCatalogOnlyToGitHub() {
  if (state.busy) return;
  const files = [
    { path: CONFIG.eventsCatalogPath, content: JSON.stringify({ version: 1, events: state.catalogEvents }, null, 2) + '\n' }
  ];
  const ok = await pushCommitToGitHub(files, 'Atualizar catálogo de eventos');
  if (ok) {
    state.catalogDirty = false;
    renderCatalog();
  }
}

async function pushCommitToGitHub(files, message) {
  const owner = el.ghOwner.value.trim();
  const repo = el.ghRepo.value.trim();
  const branch = el.ghBranch.value.trim() || 'main';
  const token = el.ghToken.value.trim();

  if (!owner || !repo || !token) {
    showToast('Preencha usuário, repositório e GitHub Token (PAT).');
    if (!token) el.ghToken.focus();
    return false;
  }
  localStorage.setItem('admin_gh_pat', token);

  state.busy = true;
  el.btnPublishGh.disabled = true;
  el.btnSaveCatalogGh.disabled = true;

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };
  const apiBase = `https://api.github.com/repos/${owner}/${repo}`;

  const ghFetch = async (path, opts = {}) => {
    const res = await fetch(`${apiBase}${path}`, { ...opts, headers });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.message || `GitHub HTTP ${res.status}`);
    }
    return res.json();
  };

  try {
    el.statStatus.textContent = 'Conectando ao GitHub...';
    const refData = await ghFetch(`/git/ref/heads/${encodeURIComponent(branch)}`);
    const baseCommitSha = refData.object.sha;
    const commitData = await ghFetch(`/git/commits/${baseCommitSha}`);
    const baseTreeSha = commitData.tree.sha;

    const treeItems = new Array(files.length);
    let uploaded = 0;
    const concurrency = 4;
    let cursor = 0;

    async function worker() {
      while (cursor < files.length) {
        const idx = cursor++;
        const f = files[idx];
        const isBlob = f.content instanceof Blob;
        const payload = isBlob
          ? { content: await blobToBase64(f.content), encoding: 'base64' }
          : { content: f.content, encoding: 'utf-8' };

        const blobRes = await ghFetch('/git/blobs', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        treeItems[idx] = {
          path: f.path,
          mode: '100644',
          type: 'blob',
          sha: blobRes.sha
        };
        uploaded++;
        el.progressBar.value = Math.round((uploaded / files.length) * 100);
        el.statStatus.textContent = `Enviando p/ GitHub (${uploaded}/${files.length})...`;
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));

    el.statStatus.textContent = 'Criando commit no GitHub...';
    const treeRes = await ghFetch('/git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems })
    });
    const newCommit = await ghFetch('/git/commits', {
      method: 'POST',
      body: JSON.stringify({
        message,
        tree: treeRes.sha,
        parents: [baseCommitSha]
      })
    });
    await ghFetch(`/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: newCommit.sha })
    });

    el.statStatus.textContent = 'Publicado no GitHub! (Pages atualiza em ~1 min)';
    logLine(`Commit ${newCommit.sha.slice(0, 7)} enviado em ${branch}.`);
    showToast('Publicado no GitHub com sucesso!');
    return true;
  } catch (err) {
    el.statStatus.textContent = 'Erro ao publicar no GitHub';
    logLine(`ERRO GitHub: ${err.message}`);
    showToast(`Erro no GitHub: ${err.message}`);
    return false;
  } finally {
    state.busy = false;
    el.btnPublishGh.disabled = !state.processed;
    el.btnSaveCatalogGh.disabled = false;
  }
}

async function saveToLocalDirectory() {
  if (!state.processed) return;
  const { slug, indexData, videosData, webpOutputs, catalogEntry } = state.processed;
  const nextCatalog = buildUpdatedCatalog(catalogEntry);

  try {
    const rootDir = await window.showDirectoryPicker({ mode: 'readwrite' });
    const eventsDir = await rootDir.getDirectoryHandle('events', { create: true });
    const slugDir = await eventsDir.getDirectoryHandle(slug, { create: true });
    const photosDir = await slugDir.getDirectoryHandle('photos', { create: true });

    el.statStatus.textContent = 'Gravando arquivos locais...';
    for (const w of webpOutputs) {
      const fh = await photosDir.getFileHandle(w.name, { create: true });
      const wr = await fh.createWritable();
      await wr.write(w.blob);
      await wr.close();
    }

    const idxFh = await slugDir.getFileHandle('faces-index.json', { create: true });
    const idxWr = await idxFh.createWritable();
    await idxWr.write(JSON.stringify(indexData));
    await idxWr.close();

    if (videosData) {
      const vidFh = await slugDir.getFileHandle('videos.json', { create: true });
      const vidWr = await vidFh.createWritable();
      await vidWr.write(JSON.stringify(videosData, null, 2) + '\n');
      await vidWr.close();
    }

    const catFh = await eventsDir.getFileHandle('events.json', { create: true });
    const catWr = await catFh.createWritable();
    await catWr.write(JSON.stringify({ version: 1, events: nextCatalog }, null, 2) + '\n');
    await catWr.close();

    state.catalogEvents = nextCatalog;
    state.catalogDirty = false;
    renderCatalog();
    el.statStatus.textContent = 'Salvo na pasta local!';
    logLine(`Salvo em events/${slug}/ e events/events.json.`);
  } catch (err) {
    if (err.name !== 'AbortError') logLine(`Erro ao salvar pasta: ${err.message}`);
  }
}

async function downloadZipArchive() {
  if (!state.processed || !window.JSZip) return;
  const { slug, indexData, videosData, webpOutputs, catalogEntry } = state.processed;
  const nextCatalog = buildUpdatedCatalog(catalogEntry);

  el.btnDownloadZip.disabled = true;
  el.statStatus.textContent = 'Gerando ZIP...';

  try {
    const zip = new window.JSZip();
    const eventsFolder = zip.folder('events');
    const slugFolder = eventsFolder.folder(slug);
    const photosFolder = slugFolder.folder('photos');

    for (const w of webpOutputs) {
      photosFolder.file(w.name, w.blob);
    }
    slugFolder.file('faces-index.json', JSON.stringify(indexData));
    if (videosData) slugFolder.file('videos.json', JSON.stringify(videosData, null, 2) + '\n');
    eventsFolder.file('events.json', JSON.stringify({ version: 1, events: nextCatalog }, null, 2) + '\n');

    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evento-${slug}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    el.statStatus.textContent = 'ZIP baixado!';
  } catch (err) {
    logLine(`Erro ZIP: ${err.message}`);
  } finally {
    el.btnDownloadZip.disabled = false;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('Falha ao ler blob'));
    reader.readAsDataURL(blob);
  });
}

function createWebpPreview(img, maxWidth, quality) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new Error('Falha ao gerar WebP'));
    }, 'image/webp', quality);
  });
}

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function uniqueStem(filename, used) {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'foto';
  let candidate = base;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base}_${n++}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function buildEventUrl(slug) {
  const base = CONFIG.siteBaseUrl.endsWith('/') ? CONFIG.siteBaseUrl : `${CONFIG.siteBaseUrl}/`;
  return `${base}?evento=${encodeURIComponent(slug)}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Link copiado!');
  } catch {
    showToast(text);
  }
}

function logLine(text) {
  el.log.textContent += `${text}\n`;
  el.log.scrollTop = el.log.scrollHeight;
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  el.toast.textContent = message;
  el.toast.hidden = false;
  state.toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
}

import { CONFIG } from './config.js';
import * as faceapiModule from 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.esm.js';

const faceapi = faceapiModule.nets ? faceapiModule : faceapiModule.default;

let modelsPromise = null;

export async function loadModels(onProgress) {
  if (modelsPromise) return modelsPromise;

  modelsPromise = (async () => {
    const base = CONFIG.modelBaseUrl;
    let loaded = 0;
    onProgress?.('Carregando modelos de IA (0/3)...');
    const step = (netPromise) => netPromise.then(() => {
      loaded += 1;
      onProgress?.(`Carregando modelos de IA (${loaded}/3)...`);
    });
    await Promise.all([
      step(faceapi.nets.ssdMobilenetv1.loadFromUri(base)),
      step(faceapi.nets.faceLandmark68Net.loadFromUri(base)),
      step(faceapi.nets.faceRecognitionNet.loadFromUri(base))
    ]);
    onProgress?.('Modelos prontos.');
  })().catch((err) => {
    modelsPromise = null;
    throw err;
  });

  return modelsPromise;
}

export function loadImage(source) {
  if (source instanceof HTMLImageElement) {
    if (source.complete && source.naturalWidth > 0) return Promise.resolve(source);
    return new Promise((resolve, reject) => {
      source.addEventListener('load', () => resolve(source), { once: true });
      source.addEventListener('error', () => reject(new Error('Falha ao carregar imagem.')), { once: true });
    });
  }

  if (source instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap)) {
    return Promise.resolve(source);
  }

  return new Promise((resolve, reject) => {
    const isBlob = source instanceof Blob || (
      source && typeof source === 'object' && typeof source.slice === 'function' && typeof source.type === 'string'
    );
    const url = isBlob ? URL.createObjectURL(source) : String(source);
    const img = new Image();
    if (!isBlob && /^https?:/i.test(url)) img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (isBlob) URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      if (isBlob) URL.revokeObjectURL(url);
      reject(new Error('Não foi possível decodificar a imagem.'));
    };
    img.src = url;
  });
}

export function drawResizedCanvas(image, maxDim = CONFIG.detectionMaxDim) {
  const originalWidth = image.naturalWidth || image.width;
  const originalHeight = image.naturalHeight || image.height;
  if (!originalWidth || !originalHeight) {
    throw new Error('Imagem com dimensões inválidas.');
  }

  const maxSide = Math.max(originalWidth, originalHeight);
  const scale = maxSide > maxDim ? maxDim / maxSide : 1;
  const width = Math.max(1, Math.round(originalWidth * scale));
  const height = Math.max(1, Math.round(originalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);

  return { canvas, originalWidth, originalHeight, scale };
}

export async function extractAllFaces(source, options = {}) {
  const {
    maxDim = CONFIG.detectionMaxDim,
    minConfidence = CONFIG.minConfidence,
    onProgress
  } = options;

  await loadModels(onProgress);
  const image = await loadImage(source);
  const { canvas } = drawResizedCanvas(image, maxDim);
  const width = canvas.width;
  const height = canvas.height;

  try {
    const detectorOpts = new faceapi.SsdMobilenetv1Options({ minConfidence });
    const detections = await faceapi
      .detectAllFaces(canvas, detectorOpts)
      .withFaceLandmarks()
      .withFaceDescriptors();

    const faces = detections.map((det) => {
      const box = det.detection.box;
      return {
        box: {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height)
        },
        score: Number(det.detection.score.toFixed(4)),
        descriptor: det.descriptor
      };
    });

    return { width, height, faces };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function extractPrimaryFace(source, options = {}) {
  const result = await extractAllFaces(source, { ...options, maxDim: options.maxDim ?? 512 });
  if (result.faces.length === 0) return null;

  let primary = result.faces[0];
  let maxArea = primary.box.width * primary.box.height;

  for (let i = 1; i < result.faces.length; i++) {
    const f = result.faces[i];
    const area = f.box.width * f.box.height;
    if (area > maxArea) {
      primary = f;
      maxArea = area;
    }
  }

  return {
    face: primary,
    totalFaces: result.faces.length,
    width: result.width,
    height: result.height
  };
}

export function euclideanDistance(a, b) {
  if (!a || !b || a.length !== b.length) {
    throw new Error('Descritores incompatíveis para cálculo de distância.');
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function findMatchingPhotos(queryDescriptor, photos, threshold = CONFIG.defaultThreshold) {
  const matches = [];

  for (const photo of photos) {
    const faces = photo.faces || [];
    let bestDist = Infinity;
    let bestBox = null;

    for (const face of faces) {
      if (!face.descriptor) continue;
      const dist = euclideanDistance(queryDescriptor, face.descriptor);
      if (dist < bestDist) {
        bestDist = dist;
        bestBox = face.box || null;
      }
    }

    if (bestDist <= threshold) {
      matches.push({
        photo,
        distance: bestDist,
        bestBox
      });
    }
  }

  matches.sort((a, b) => a.distance - b.distance);
  return matches;
}

export function roundDescriptor(descriptor, decimals = CONFIG.descriptorDecimals) {
  const factor = 10 ** decimals;
  const out = new Array(descriptor.length);
  for (let i = 0; i < descriptor.length; i++) {
    out[i] = Math.round(descriptor[i] * factor) / factor;
  }
  return out;
}

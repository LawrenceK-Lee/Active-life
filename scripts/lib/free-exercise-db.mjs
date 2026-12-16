// Shared helpers for the free-exercise-db scripts (https://github.com/yuhonas/free-exercise-db).
// The dataset is public domain (Unlicense).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW_DIR = path.join(ROOT, 'data', 'raw', 'free-exercise-db');
export const DATASET_FILE = path.join(RAW_DIR, 'exercises.json');
export const IMAGES_DIR = path.join(RAW_DIR, 'images');

const RAW_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main';
export const DATASET_URL = `${RAW_BASE}/dist/exercises.json`;
export const BUCKET = 'exercise-images';

/** Raw GitHub URL of a dataset image, e.g. "3_4_Sit-Up/0.jpg". */
export function datasetImageUrl(datasetImagePath) {
  return `${RAW_BASE}/exercises/${datasetImagePath}`;
}

/**
 * Dataset ids look like "3_4_Sit-Up", but exercises.slug must match ^[a-z0-9][a-z0-9_-]*$,
 * so the slug is the id lowercased (verified unique across the dataset).
 */
export function slugFromId(id) {
  const slug = id.toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(slug)) {
    throw new Error(`Dataset id "${id}" does not produce a valid slug`);
  }
  return slug;
}

/** Loads exercises.json, downloading it unless a cached copy exists (or refresh is true). */
export async function loadDataset({ refresh = false } = {}) {
  if (refresh || !fs.existsSync(DATASET_FILE)) {
    console.log(`Downloading ${DATASET_URL}`);
    const res = await fetch(DATASET_URL);
    if (!res.ok) throw new Error(`Download failed: HTTP ${res.status} ${res.statusText}`);
    const text = await res.text();
    JSON.parse(text); // fail before caching a broken file
    fs.mkdirSync(RAW_DIR, { recursive: true });
    fs.writeFileSync(DATASET_FILE, text);
  } else {
    console.log(`Using cached ${path.relative(ROOT, DATASET_FILE)} (pass --refresh to re-download)`);
  }
  const data = JSON.parse(fs.readFileSync(DATASET_FILE, 'utf8'));
  if (!Array.isArray(data)) throw new Error('exercises.json is not an array');
  return data;
}

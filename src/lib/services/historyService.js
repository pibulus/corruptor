// ===================================================================
// HISTORY — recent curses with local-only click-to-restore snapshots
// ===================================================================
// Metadata (name, kind, note, tiny preview) lives in localStorage; the
// restorable corrupted blobs/text live in-memory for the session AND in
// local-only IndexedDB (capped to MAX_ENTRIES = 25, wiped on clear).
// Nothing ever leaves the browser.

import { writable } from "svelte/store";
import { browser } from "$app/environment";

const KEY = "corruptor-history";
const MAX_ENTRIES = 25;
const DB_NAME = "corruptor-recent-v1";
const STORE_NAME = "items";
const MAX_PERSIST_BLOB_BYTES = 12 * 1024 * 1024;
const MAX_PERSIST_SOURCE_BYTES = 8 * 1024 * 1024;

/** In-memory session cache for instant zero-latency restoration */
const sessionCache = new Map();

let dbPromise = null;

function openDb() {
  if (!browser || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbPut(record) {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGet(id) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPrune(keepIds) {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        for (const k of req.result || []) {
          if (!keepIds.has(k)) store.delete(k);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbClear() {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function load() {
  if (!browser) return [];
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const history = writable(load());

function persist(list) {
  if (browser) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // If quota hit because of thumbnails, retry stripped of thumbs
      try {
        const slim = list.map((item) => {
          const copy = { ...item };
          delete copy.thumb;
          return copy;
        });
        localStorage.setItem(KEY, JSON.stringify(slim));
      } catch {
        /* private mode / quota — ignore */
      }
    }
  }
}

/** Generate a tiny 56px thumbnail data URL for image history rows. */
async function makeThumb(blob) {
  if (!browser || !blob || !blob.type?.startsWith("image/")) return "";
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const max = 56;
        const w = img.naturalWidth || img.width || max;
        const h = img.naturalHeight || img.height || max;
        const scale = Math.min(1, max / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL("image/jpeg", 0.65));
      } catch {
        resolve("");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    img.src = url;
  });
}

function buildSnapshot(id, r, meta = {}) {
  return {
    id,
    historyId: id,
    name: r.name,
    kind: r.kind || "",
    type: r.type || r.blob?.type || "",
    note: r.error ? "wouldn't break" : r.note || r.kind || "cursed",
    inputSize: r.inputSize ?? 0,
    outputSize: r.outputSize ?? r.blob?.size ?? 0,
    saved: r.saved ?? 0,
    ratio: r.ratio ?? 1,
    grew: Boolean(r.grew),
    error: r.error || undefined,
    text: typeof r.text === "string" ? r.text : undefined,
    blob: r.blob || null,
    visionBlob: r.visionBlob || null,
    sourceBlob: r.sourceBlob || meta.sourceBlob || null,
    sourceName: meta.sourceName || r.sourceBlob?.name || r.name,
    sourceText: typeof meta.sourceText === "string" ? meta.sourceText : undefined,
    seed: r.seed ?? meta.seed ?? 0,
    chaos: r.chaos ?? meta.chaos ?? 0.4,
    amount: typeof meta.amount === "number" ? meta.amount : 38,
    channel: meta.channel || "wild",
    roll: typeof meta.roll === "number" ? meta.roll : 0,
    sessionSeed: meta.sessionSeed || r.seed || 0,
    at: nowMs(),
  };
}

function toPersistableRecord(snap) {
  const rec = {
    id: snap.id,
    name: snap.name,
    kind: snap.kind,
    type: snap.type,
    note: snap.note,
    inputSize: snap.inputSize,
    outputSize: snap.outputSize,
    error: snap.error,
    text: snap.text,
    sourceName: snap.sourceName,
    sourceText:
      typeof snap.sourceText === "string" && snap.sourceText.length <= 131072
        ? snap.sourceText
        : undefined,
    seed: snap.seed,
    chaos: snap.chaos,
    amount: snap.amount,
    channel: snap.channel,
    roll: snap.roll,
    sessionSeed: snap.sessionSeed,
    at: snap.at,
  };
  if (snap.blob && snap.blob.size <= MAX_PERSIST_BLOB_BYTES) {
    rec.blob = snap.blob;
  }
  if (snap.visionBlob && snap.visionBlob.size <= MAX_PERSIST_BLOB_BYTES) {
    rec.visionBlob = snap.visionBlob;
  }
  if (snap.sourceBlob && snap.sourceBlob.size <= MAX_PERSIST_SOURCE_BYTES) {
    rec.sourceBlob = snap.sourceBlob;
  }
  return rec;
}

function makeMetadataEntry(snap, thumb = "") {
  const preview =
    typeof snap.text === "string"
      ? snap.text.replace(/\s+/g, " ").trim().slice(0, 64)
      : "";
  return {
    id: snap.id,
    name: snap.name,
    kind: snap.kind,
    note: snap.note,
    outputSize: snap.outputSize,
    at: snap.at,
    restorable: Boolean(snap.blob || typeof snap.text === "string"),
    ...(thumb ? { thumb } : {}),
    ...(preview ? { preview } : {}),
  };
}

/**
 * Record one finished curse result (the shape from corruptService).
 * Returns the new entry id so callers can associate & update on dial.
 * @param {any} r
 * @param {any} [meta]
 * @returns {string}
 */
export function recordHistory(r, meta = {}) {
  if (!r) return "";
  const id = makeId();
  const snap = buildSnapshot(id, r, meta);
  sessionCache.set(id, snap);

  const entry = makeMetadataEntry(snap);
  let keepIds = new Set();
  history.update((list) => {
    const next = [entry, ...list].slice(0, MAX_ENTRIES);
    keepIds = new Set(next.map((e) => e.id).filter(Boolean));
    for (const key of sessionCache.keys()) {
      if (!keepIds.has(key)) sessionCache.delete(key);
    }
    persist(next);
    return next;
  });

  if (browser) {
    idbPut(toPersistableRecord(snap)).then(() => idbPrune(keepIds));
    if (r.kind === "image" && r.blob && !r.error) {
      makeThumb(r.blob).then((thumb) => {
        if (!thumb) return;
        history.update((list) => {
          const next = list.map((item) =>
            item.id === id ? { ...item, thumb } : item,
          );
          persist(next);
          return next;
        });
      });
    }
  }

  return id;
}

/**
 * Update an existing recent entry in place (used when dialing the chaos slider
 * so the tuned masterpiece is what gets restored without spamming new rows).
 * @param {string} id
 * @param {any} r
 * @param {any} [meta]
 */
export function updateHistory(id, r, meta = {}) {
  if (!id || !r) return;
  const snap = buildSnapshot(id, r, meta);
  sessionCache.set(id, snap);

  const entry = makeMetadataEntry(snap);
  history.update((list) => {
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return list;
    const prev = list[idx];
    const next = [...list];
    next[idx] = { ...prev, ...entry, thumb: prev.thumb || entry.thumb };
    persist(next);
    return next;
  });

  if (browser) {
    idbPut(toPersistableRecord(snap));
    if (r.kind === "image" && r.blob && !r.error) {
      makeThumb(r.blob).then((thumb) => {
        if (!thumb) return;
        history.update((list) => {
          const next = list.map((item) =>
            item.id === id ? { ...item, thumb } : item,
          );
          persist(next);
          return next;
        });
      });
    }
  }
}

/**
 * Load a restorable snapshot by entry id (checks session RAM first, then IDB).
 * @param {string} id
 */
export async function loadHistoryItem(id) {
  if (!id) return null;
  if (sessionCache.has(id)) {
    return sessionCache.get(id);
  }
  const rec = await idbGet(id);
  if (!rec) return null;

  // Reconstruct a Blob for text entries if needed
  let blob = rec.blob || null;
  if (!blob && typeof rec.text === "string") {
    blob = new Blob([rec.text], { type: rec.type || "text/plain" });
  }
  if (!blob && typeof rec.text !== "string") return null;

  const restored = {
    ...rec,
    historyId: rec.id,
    blob,
    saved: 0,
    ratio: 1,
    grew: false,
  };
  sessionCache.set(id, restored);
  return restored;
}

export function clearHistory() {
  sessionCache.clear();
  history.set([]);
  persist([]);
  if (browser) {
    idbClear();
  }
}

function nowMs() {
  return Date.now();
}

/** Total bytes saved across all recorded jobs. */
export function totalSaved(list) {
  return list.reduce((a, e) => a + (e.saved || 0), 0);
}

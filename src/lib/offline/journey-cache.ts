// IndexedDB mirror of journey data for offline support.
//
// Why IndexedDB instead of relying purely on the service-worker API cache:
// journeys are *written* via PATCH (completion + GPS trace). A stale SW
// cache entry could serve an outdated history; an explicit local mirror
// updated at write time is authoritative for the offline view.
//
// All operations are best-effort: if IndexedDB is unavailable (private
// browsing, old browsers), every function resolves silently and the app
// degrades to online-only, exactly as before.

import type { JourneySummary } from "@/lib/api-client";

const DB_NAME = "iitgn-walk";
const DB_VERSION = 1;
const JOURNEY_STORE = "journeys";

export interface CachedJourney extends JourneySummary {
  /** ISO timestamp of when this record was last synced from the server. */
  cachedAt: string;
  /** Serialized GPS trace for replay while offline (may be empty). */
  gpsTrace?: Array<{ lat: number; lng: number; accuracyM?: number; capturedTs: string }>;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const p: Promise<IDBDatabase> = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(JOURNEY_STORE)) {
        const store = db.createObjectStore(JOURNEY_STORE, { keyPath: "id" });
        store.createIndex("startTs", "startTs");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
  dbPromise = p.catch((err: unknown) => {
    dbPromise = null; // allow retry later (e.g. after permissions change)
    throw err;
  });
  return dbPromise;
}

/** Read all cached journeys, newest first. Returns [] on any failure. */
export async function getCachedJourneys(): Promise<CachedJourney[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(JOURNEY_STORE, "readonly");
      const idx = tx.objectStore(JOURNEY_STORE).index("startTs");
      const req = idx.openCursor(null, "prev"); // newest first
      const out: CachedJourney[] = [];
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          out.push(cursor.value as CachedJourney);
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

/** Upsert one journey (with optional GPS trace) into the offline cache. */
export async function cacheJourney(journey: CachedJourney): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(JOURNEY_STORE, "readwrite");
      tx.objectStore(JOURNEY_STORE).put(journey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // best-effort
  }
}

/**
 * Sync the cache from a fresh server list. Server data wins; local-only
 * GPS traces (recorded but not yet flushed) are preserved.
 */
export async function syncJourneys(
  serverJourneys: JourneySummary[],
): Promise<CachedJourney[]> {
  const existing = await getCachedJourneys();
  const byId = new Map(existing.map((j) => [j.id, j]));
  const now = new Date().toISOString();

  for (const s of serverJourneys) {
    const prev = byId.get(s.id);
    byId.set(s.id, {
      ...s,
      cachedAt: now,
      // Keep a locally-cached trace if the server summary doesn't include one.
      gpsTrace: prev?.gpsTrace,
    });
  }

  const all = Array.from(byId.values()).sort((a, b) =>
    b.startTs.localeCompare(a.startTs),
  );

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(JOURNEY_STORE, "readwrite");
      const store = tx.objectStore(JOURNEY_STORE);
      for (const j of all) store.put(j);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // best-effort
  }
  return all;
}

/** Attach a GPS trace to a cached journey (called when a journey completes). */
export async function cacheJourneyTrace(
  id: string,
  gpsTrace: NonNullable<CachedJourney["gpsTrace"]>,
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(JOURNEY_STORE, "readwrite");
      const store = tx.objectStore(JOURNEY_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as CachedJourney | undefined;
        if (existing) {
          store.put({ ...existing, gpsTrace, cachedAt: new Date().toISOString() });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // best-effort
  }
}

/** Fetch a journey's GPS trace: server first, IndexedDB fallback. */
export async function fetchJourneyWithTrace(
  id: string,
): Promise<{ journey: JourneySummary; gpsTrace: CachedJourney["gpsTrace"] }> {
  try {
    const res = await fetch(`/api/journeys/${id}`);
    if (res.ok) {
      const data = await res.json();
      const trace = (data.gpsTrace ?? []).map(
        (g: { lat: number; lng: number; accuracyM?: number; capturedTs: string }) => ({
          lat: g.lat,
          lng: g.lng,
          accuracyM: g.accuracyM,
          capturedTs: g.capturedTs,
        }),
      );
      // Update the local mirror so future offline replays work.
      if (trace.length > 0) {
        void cacheJourneyTrace(id, trace);
      }
      return { journey: data.journey as JourneySummary, gpsTrace: trace };
    }
  } catch {
    // offline → fall through to cache
  }

  const cached = await getCachedJourneys();
  const hit = cached.find((j) => j.id === id);
  if (!hit) throw new Error("Journey not available offline");
  return { journey: hit, gpsTrace: hit.gpsTrace ?? [] };
}

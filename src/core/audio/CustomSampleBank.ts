import type { NoteToken } from '../../lib/drumConfig';
import type { SampleBankOverlay } from './TongueDrumEngine';

const DB_NAME = 'btds-custom-samples-v1';
const STORE_NAME = 'samples';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Lokální banka reálných nahraných/importovaných samplů (.wav/.ogg/.mp3)
 * pro konkrétní kus Shamann 14″ uložená v IndexedDB (100 % offline v PWA).
 */
export class CustomSampleBank implements SampleBankOverlay {
  private buffers = new Map<NoteToken, AudioBuffer>();
  private rawBytes = new Map<NoteToken, ArrayBuffer>();
  private loadedFromDb = false;

  getBuffer(token: NoteToken): AudioBuffer | null {
    return this.buffers.get(token) ?? null;
  }

  hasAny(): boolean {
    return this.buffers.size > 0;
  }

  count(): number {
    return Math.max(this.buffers.size, this.rawBytes.size);
  }

  listLoadedTokens(): NoteToken[] {
    return Array.from(new Set([...this.buffers.keys(), ...this.rawBytes.keys()]));
  }

  async hydrate(ctx: AudioContext | null): Promise<number> {
    if (!this.loadedFromDb) {
      const db = await openDb();
      if (db) {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const cursorReq = store.openCursor();
          cursorReq.onsuccess = () => {
            const cur = cursorReq.result;
            if (!cur) {
              resolve();
              return;
            }
            if (typeof cur.key === 'string' && cur.value instanceof ArrayBuffer) {
              this.rawBytes.set(cur.key as NoteToken, cur.value);
            }
            cur.continue();
          };
          cursorReq.onerror = () => resolve();
        });
      }
      this.loadedFromDb = true;
    }

    if (ctx) {
      for (const [tok, bytes] of this.rawBytes.entries()) {
        if (this.buffers.has(tok)) continue;
        try {
          const decoded = await ctx.decodeAudioData(bytes.slice(0));
          this.buffers.set(tok, decoded);
        } catch {
          // Skip invalid stored audio
        }
      }
    }
    return this.count();
  }

  async putSample(token: NoteToken, bytes: ArrayBuffer, ctx: AudioContext): Promise<boolean> {
    try {
      const decoded = await ctx.decodeAudioData(bytes.slice(0));
      this.rawBytes.set(token, bytes.slice(0));
      this.buffers.set(token, decoded);

      const db = await openDb();
      if (db) {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(bytes.slice(0), token);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  async clearAll(): Promise<void> {
    this.buffers.clear();
    this.rawBytes.clear();
    const db = await openDb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  }
}

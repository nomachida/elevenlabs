/**
 * Local-Only Custom Character Avatar Store (IndexedDB)
 *
 * - User-uploaded images are NEVER sent to any server (zero copyright hosting risk,
 *   zero storage cost, Zero-PII preserved).
 * - Resizes images cleanly on an offscreen Canvas and extracts a nighttime-friendly
 *   accent color so the spatial aura harmonizes with the custom portrait.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeAvatarStore = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const DB_NAME = "yorune_local_avatars_v1";
  const STORE_NAME = "avatars";

  function openDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB is not available"));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "characterId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function rgbToAccentHex(r, g, b) {
    // Lift dark colors slightly and keep saturation gentle for OLED night mode
    const max = Math.max(r, g, b, 1);
    const scale = max < 155 ? 175 / max : 1;
    const nr = Math.min(235, Math.max(95, Math.round(r * scale)));
    const ng = Math.min(235, Math.max(95, Math.round(g * scale)));
    const nb = Math.min(245, Math.max(110, Math.round(b * scale)));
    const hex = "#" + [nr, ng, nb].map((v) => v.toString(16).padStart(2, "0")).join("");
    return {
      accent: hex,
      accentSoft: `rgba(${nr}, ${ng}, ${nb}, 0.36)`,
    };
  }

  async function processImageFile(file, maxDim = 960) {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * ratio));
    const h = Math.max(1, Math.round(bitmap.height * ratio));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, w, h);

    // Sample a small 24x24 grid to extract a pleasing ambient accent color
    const sample = document.createElement("canvas");
    sample.width = 24;
    sample.height = 24;
    const sCtx = sample.getContext("2d");
    sCtx.drawImage(bitmap, 0, 0, 24, 24);
    const pixels = sCtx.getImageData(0, 0, 24, 24).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 30 && lum < 235) {
        rSum += r;
        gSum += g;
        bSum += b;
        count += 1;
      }
    }
    const theme =
      count > 0
        ? rgbToAccentHex(rSum / count, gSum / count, bSum / count)
        : { accent: "#9b87f5", accentSoft: "rgba(155, 135, 245, 0.35)" };

    const dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (bitmap.close) bitmap.close();
    return { dataUrl, ...theme };
  }

  async function saveCustomAvatar(characterId, file) {
    const processed = await processImageFile(file);
    const db = await openDb();
    const record = {
      characterId,
      dataUrl: processed.dataUrl,
      accent: processed.accent,
      accentSoft: processed.accentSoft,
      updatedAt: Date.now(),
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return record;
  }

  async function getCustomAvatar(characterId) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(characterId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  async function deleteCustomAvatar(characterId) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(characterId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    saveCustomAvatar,
    getCustomAvatar,
    deleteCustomAvatar,
    rgbToAccentHex,
  };
});

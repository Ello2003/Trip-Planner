import { AppState, APP_VERSION } from '../types';
import { getDocBlob, putDocBlob } from './docStore';
import { migrateState } from './storage';

export interface BackupArchiveManifest {
  appVersion: string;
  schemaVersion: number;
  exportedAt: string;
  tripCount: number;
  categoryCount: number;
  sheetCount: number;
  attachmentCount: number;
}

/**
 * Packs the active AppState ledger + IndexedDB attachment blobs into a raw ZIP Uint8Array using fflate.
 */
export async function exportZipArchive(state: AppState): Promise<Uint8Array> {
  const fflate = await import('fflate');

  const attachmentsRecord: Record<string, string> = {}; // blobId -> base64
  let attachmentCount = 0;

  for (const t of state.trips || []) {
    for (const doc of t.documents || []) {
      const blobId = doc.blobId || doc.id;
      const blob = await getDocBlob(blobId);
      if (blob) {
        const arrayBuf = await blob.arrayBuffer();
        const bytes = new Uint8Array(arrayBuf);
        let binary = '';
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        attachmentsRecord[blobId] = btoa(binary);
        attachmentCount++;
      }
    }
  }

  const manifest: BackupArchiveManifest = {
    appVersion: APP_VERSION,
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    tripCount: state.trips.length,
    categoryCount: state.categories.length,
    sheetCount: state.sheets.length,
    attachmentCount
  };

  const slimState = {
    categories: state.categories,
    sheets: state.sheets,
    trips: state.trips,
    trash: state.trash,
    activityLog: state.activityLog,
    settings: state.settings
  };

  const filesObj: Record<string, Uint8Array> = {
    'manifest.json': fflate.strToU8(JSON.stringify(manifest, null, 2)),
    'ledger.json': fflate.strToU8(JSON.stringify(slimState, null, 2)),
    'attachments.json': fflate.strToU8(JSON.stringify(attachmentsRecord, null, 2))
  };

  return new Promise((resolve, reject) => {
    fflate.zip(filesObj, { level: 6 }, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}

export interface RestoredArchiveResult {
  state: AppState;
  manifest: BackupArchiveManifest;
  restoredAttachmentsCount: number;
}

/**
 * Unzips and restores an archive file, populating both ledger state and IndexedDB attachment blobs.
 */
export async function restoreZipArchive(zipFile: File | ArrayBuffer): Promise<RestoredArchiveResult> {
  const fflate = await import('fflate');

  let buffer: Uint8Array;
  if (zipFile instanceof File) {
    const buf = await zipFile.arrayBuffer();
    buffer = new Uint8Array(buf);
  } else {
    buffer = new Uint8Array(zipFile);
  }

  const unzipped = fflate.unzipSync(buffer);

  const manifestBytes = unzipped['manifest.json'];
  const ledgerBytes = unzipped['ledger.json'];
  const attachmentsBytes = unzipped['attachments.json'];

  if (!ledgerBytes) {
    throw new Error('Invalid archive: missing ledger.json');
  }

  const manifest: BackupArchiveManifest = manifestBytes
    ? JSON.parse(fflate.strFromU8(manifestBytes))
    : { appVersion: 'unknown', schemaVersion: 1, exportedAt: new Date().toISOString(), tripCount: 0, categoryCount: 0, sheetCount: 0, attachmentCount: 0 };

  const rawLedger = JSON.parse(fflate.strFromU8(ledgerBytes));
  const migratedState = migrateState(rawLedger);

  let restoredAttachmentsCount = 0;
  if (attachmentsBytes) {
    const attachmentsRecord: Record<string, string> = JSON.parse(fflate.strFromU8(attachmentsBytes));
    for (const [blobId, b64Data] of Object.entries(attachmentsRecord)) {
      try {
        const binary = atob(b64Data);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'application/octet-stream' });
        // Find matching doc to get tripId, name, mimeType
        let foundTripId = 'imported';
        let foundName = 'attachment';
        let foundMime = 'application/octet-stream';
        for (const t of migratedState.trips || []) {
          for (const d of t.documents || []) {
            if ((d.blobId || d.id) === blobId) {
              foundTripId = t.id;
              foundName = d.name;
              foundMime = d.mimeType || foundMime;
            }
          }
        }
        await putDocBlob(blobId, foundTripId, foundName, foundMime, blob);
        restoredAttachmentsCount++;
      } catch (e) {
        console.warn(`Failed to restore attachment blob ${blobId}:`, e);
      }
    }
  }

  return {
    state: migratedState,
    manifest,
    restoredAttachmentsCount
  };
}

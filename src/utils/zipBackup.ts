import { APP_VERSION } from '../types.ts';
import type { AppState } from '../types.ts';
import { getDocBlob, putDocBlob } from './docStore.ts';
import { migrateState } from './storage.ts';
import { sanitizeSettingsForExport } from './security.ts';
import { runDataIntegrityAudit, type DataIntegrityReport } from './dataIntegrity.ts';

export interface BackupArchiveManifest {
  appVersion: string;
  schemaVersion: number;
  exportedAt: string;
  tripCount: number;
  categoryCount: number;
  sheetCount: number;
  attachmentCount: number;
  reservationCount?: number;
  flightSegmentCount?: number;
  transportSegmentCount?: number;
  travellerCount?: number;
  walletDocumentCount?: number;
  requirementCount?: number;
  loyaltyCount?: number;
  inboxCount?: number;
  taskCount?: number;
  packingTemplateCount?: number;
  destinationCount?: number;
  journalEntryCount?: number;
  mediaAssetCount?: number;
  researchCollectionCount?: number;
  researchItemCount?: number;
  assistantThreadCount?: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Packs the active AppState ledger (with private credentials stripped) + IndexedDB attachment blobs
 * into a raw ZIP Uint8Array using fflate.
 */
export async function exportZipArchive(state: AppState): Promise<Uint8Array> {
  const fflate = await import('fflate');

  const attachmentsRecord: Record<string, string> = {}; // blobId -> base64
  const seenBlobs = new Set<string>();
  let attachmentCount = 0;

  const packBlob = async (blobId?: string | null) => {
    if (!blobId || seenBlobs.has(blobId)) return;
    const blob = await getDocBlob(blobId);
    if (blob) {
      const arrayBuf = await blob.arrayBuffer();
      attachmentsRecord[blobId] = uint8ToBase64(new Uint8Array(arrayBuf));
      seenBlobs.add(blobId);
      attachmentCount++;
    }
  };

  for (const t of state.trips || []) {
    for (const doc of t.documents || []) {
      await packBlob(doc.blobId || doc.id);
    }
  }

  for (const wDoc of state.walletDocuments || []) {
    await packBlob(wDoc.blobId);
  }

  for (const inboxItem of state.travelInbox || []) {
    await packBlob(inboxItem.blobId);
  }

  for (const media of state.mediaAssets || []) {
    await packBlob(media.blobId);
  }

  const manifest: BackupArchiveManifest = {
    appVersion: APP_VERSION,
    schemaVersion: 6,
    exportedAt: new Date().toISOString(),
    tripCount: state.trips.length,
    categoryCount: state.categories.length,
    sheetCount: state.sheets.length,
    attachmentCount,
    reservationCount: (state.reservations || []).length,
    flightSegmentCount: (state.flightSegments || []).length,
    transportSegmentCount: (state.transportSegments || []).length,
    travellerCount: (state.travellers || []).length,
    walletDocumentCount: (state.walletDocuments || []).length,
    requirementCount: (state.travelRequirements || []).length,
    loyaltyCount: (state.loyaltyMemberships || []).length,
    inboxCount: (state.travelInbox || []).length,
    taskCount: (state.travelTasks || []).length,
    packingTemplateCount: (state.packingTemplates || []).length,
    destinationCount: (state.destinations || []).length,
    journalEntryCount: (state.journalEntries || []).length,
    mediaAssetCount: (state.mediaAssets || []).length,
    researchCollectionCount: (state.researchCollections || []).length,
    researchItemCount: (state.researchItems || []).length,
    assistantThreadCount: (state.assistantThreads || []).length
  };

  const slimState = {
    categories: state.categories,
    sheets: state.sheets,
    trips: state.trips,
    trash: state.trash,
    activityLog: state.activityLog,
    settings: sanitizeSettingsForExport(state.settings),
    reservations: state.reservations || [],
    travelInbox: state.travelInbox || [],
    flightSegments: state.flightSegments || [],
    transportSegments: state.transportSegments || [],
    travellers: state.travellers || [],
    walletDocuments: state.walletDocuments || [],
    travelRequirements: state.travelRequirements || [],
    loyaltyMemberships: state.loyaltyMemberships || [],
    travelTasks: state.travelTasks || [],
    packingTemplates: state.packingTemplates || [],
    dismissedReminderIds: state.dismissedReminderIds || [],
    destinations: state.destinations || [],
    journalEntries: state.journalEntries || [],
    mediaAssets: state.mediaAssets || [],
    researchCollections: state.researchCollections || [],
    researchItems: state.researchItems || [],
    savedResearchSearches: state.savedResearchSearches || [],
    dismissedInferredPreferenceIds: state.dismissedInferredPreferenceIds || [],
    dismissedRecommendationIds: state.dismissedRecommendationIds || [],
    assistantThreads: state.assistantThreads || []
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

export interface InspectedArchiveResult {
  state: AppState;
  manifest: BackupArchiveManifest;
  integrity: DataIntegrityReport;
  attachmentEntriesCount: number;
}

export interface RestoredArchiveResult {
  state: AppState;
  manifest: BackupArchiveManifest;
  integrity: DataIntegrityReport;
  restoredAttachmentsCount: number;
  failedAttachmentsCount: number;
}

async function decodeAndValidateZipBuffer(zipFile: File | ArrayBuffer | Uint8Array): Promise<{
  migratedState: AppState;
  manifest: BackupArchiveManifest;
  integrity: DataIntegrityReport;
  attachmentsRecord: Record<string, string>;
}> {
  const fflate = await import('fflate');

  let buffer: Uint8Array;
  if (zipFile instanceof Uint8Array) {
    buffer = zipFile;
  } else if (typeof File !== 'undefined' && zipFile instanceof File) {
    const buf = await zipFile.arrayBuffer();
    buffer = new Uint8Array(buf);
  } else {
    buffer = new Uint8Array(zipFile as ArrayBuffer);
  }

  if (buffer.byteLength === 0) {
    throw new Error('Archive file is empty.');
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = fflate.unzipSync(buffer);
  } catch {
    throw new Error('Archive could not be decompressed — file may be corrupted or truncated.');
  }

  const manifestBytes = unzipped['manifest.json'];
  const ledgerBytes = unzipped['ledger.json'];
  const attachmentsBytes = unzipped['attachments.json'];

  if (!ledgerBytes) {
    throw new Error('Invalid archive: missing ledger.json');
  }

  let rawLedger: any;
  try {
    rawLedger = JSON.parse(fflate.strFromU8(ledgerBytes));
  } catch {
    throw new Error('Invalid archive: ledger.json contains malformed JSON.');
  }

  if (!rawLedger || typeof rawLedger !== 'object' || !Array.isArray(rawLedger.trips)) {
    throw new Error('Invalid archive: ledger.json does not contain a valid trips array.');
  }

  let manifest: BackupArchiveManifest;
  try {
    manifest = manifestBytes
      ? JSON.parse(fflate.strFromU8(manifestBytes))
      : {
          appVersion: 'unknown',
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          tripCount: rawLedger.trips.length,
          categoryCount: Array.isArray(rawLedger.categories) ? rawLedger.categories.length : 0,
          sheetCount: Array.isArray(rawLedger.sheets) ? rawLedger.sheets.length : 0,
          attachmentCount: 0
        };
  } catch {
    throw new Error('Invalid archive: manifest.json contains malformed JSON.');
  }

  let attachmentsRecord: Record<string, string> = {};
  if (attachmentsBytes) {
    try {
      const parsedAtt = JSON.parse(fflate.strFromU8(attachmentsBytes));
      if (parsedAtt && typeof parsedAtt === 'object' && !Array.isArray(parsedAtt)) {
        attachmentsRecord = parsedAtt as Record<string, string>;
      }
    } catch {
      throw new Error('Invalid archive: attachments.json contains malformed JSON.');
    }
  }

  const migratedState = migrateState(rawLedger);
  const integrity = runDataIntegrityAudit(migratedState);

  return { migratedState, manifest, integrity, attachmentsRecord };
}

/**
 * Read-only pre-restore inspection: validates archive structure, migrates copy in memory,
 * and computes DataIntegrityReport WITHOUT writing to IndexedDB or modifying existing state.
 */
export async function inspectZipArchive(zipFile: File | ArrayBuffer | Uint8Array): Promise<InspectedArchiveResult> {
  const { migratedState, manifest, integrity, attachmentsRecord } = await decodeAndValidateZipBuffer(zipFile);
  return {
    state: migratedState,
    manifest,
    integrity,
    attachmentEntriesCount: Object.keys(attachmentsRecord).length
  };
}

/**
 * Validates archive integrity first, then restores ledger state and IndexedDB attachment blobs.
 * If validation fails, throws cleanly without mutating existing state or IndexedDB.
 */
export async function restoreZipArchive(zipFile: File | ArrayBuffer | Uint8Array): Promise<RestoredArchiveResult> {
  const { migratedState, manifest, integrity, attachmentsRecord } = await decodeAndValidateZipBuffer(zipFile);

  let restoredAttachmentsCount = 0;
  let failedAttachmentsCount = 0;

  for (const [blobId, b64Data] of Object.entries(attachmentsRecord)) {
    try {
      const binary = atob(b64Data);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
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
      for (const w of migratedState.walletDocuments || []) {
        if (w.blobId === blobId) {
          foundTripId = w.tripId || 'wallet';
          foundName = w.fileName || w.name;
          foundMime = w.mimeType || foundMime;
        }
      }
      for (const ib of migratedState.travelInbox || []) {
        if (ib.blobId === blobId) {
          foundTripId = ib.tripId || 'inbox';
          foundName = ib.fileName;
          foundMime = ib.mimeType || foundMime;
        }
      }
      for (const ma of migratedState.mediaAssets || []) {
        if (ma.blobId === blobId) {
          foundTripId = ma.tripId || 'media';
          foundName = ma.fileName;
          foundMime = ma.mimeType || foundMime;
        }
      }

      const blob = new Blob([bytes], { type: foundMime });
      await putDocBlob(blobId, foundTripId, foundName, foundMime, blob);
      restoredAttachmentsCount++;
    } catch (e) {
      failedAttachmentsCount++;
      console.warn(`Failed to restore attachment blob ${blobId}:`, e);
    }
  }

  return {
    state: migratedState,
    manifest,
    integrity,
    restoredAttachmentsCount,
    failedAttachmentsCount
  };
}

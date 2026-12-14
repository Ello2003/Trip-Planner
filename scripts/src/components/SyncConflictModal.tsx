import React from 'react';
import { AlertTriangle, Cloud, Copy, HardDrive } from 'lucide-react';
import type { ConflictResolutionStrategy, SyncConflictRecord } from '../utils/cloudSyncEngine';
import { ModalWrapper } from './Modals';
import { fmt } from '../utils/helpers';

interface SyncConflictModalProps {
  conflicts: SyncConflictRecord[];
  onResolve: (conflict: SyncConflictRecord, strategy: ConflictResolutionStrategy) => void;
  onClose: () => void;
}

export const SyncConflictModal: React.FC<SyncConflictModalProps> = ({
  conflicts,
  onResolve,
  onClose
}) => {
  const fmtTs = (ts: number | null) =>
    ts
      ? new Date(ts).toLocaleString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : 'Not recorded';

  return (
    <ModalWrapper title="Cloud Synchronisation Conflicts" wide onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: '6px',
            border: '1px solid var(--brass)',
            background: 'var(--paper)',
            fontSize: '12.5px',
            color: 'var(--ink)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px'
          }}
        >
          <AlertTriangle size={16} style={{ color: 'var(--brass-dark)', flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>No data was silently overwritten.</strong> Review both versions below and choose whether to upload your local copy, adopt the cloud version (your local copy is preserved in Trash), or keep both as separate trips.
          </div>
        </div>

        {conflicts.length === 0 ? (
          <div className="empty-state">All synchronisation conflicts have been resolved.</div>
        ) : (
          conflicts.map(conflict => (
            <div
              key={conflict.tripId}
              style={{
                border: '1px solid var(--paper-edge)',
                borderRadius: '8px',
                background: 'var(--paper)',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '16px', color: 'var(--ink)' }}>
                  {conflict.tripName}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '2px' }}>{conflict.summary}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                <div
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: '6px',
                    padding: '10px 12px',
                    background: 'var(--cream)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--ink)' }}>
                    <HardDrive size={13} /> Local Version
                  </div>
                  <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginTop: '6px', lineHeight: 1.6 }}>
                    <div>Updated: {fmtTs(conflict.localUpdatedAt)}</div>
                    <div>Status: {conflict.localTrip.status}</div>
                    <div>Budget: {fmt(conflict.localTrip.budget)}</div>
                    <div>Expenses: {conflict.localTrip.expenses?.length || 0}</div>
                    <div>Itinerary stops: {conflict.localTrip.planItems?.length || 0}</div>
                    <div>Research places: {conflict.localTrip.research?.length || 0}</div>
                  </div>
                </div>

                <div
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: '6px',
                    padding: '10px 12px',
                    background: 'var(--cream)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--ink)' }}>
                    <Cloud size={13} /> Cloud Version
                  </div>
                  {conflict.remoteTrip ? (
                    <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginTop: '6px', lineHeight: 1.6 }}>
                      <div>Updated: {fmtTs(conflict.remoteUpdatedAt)}</div>
                      <div>Status: {conflict.remoteTrip.status}</div>
                      <div>Budget: {fmt(conflict.remoteTrip.budget)}</div>
                      <div>Expenses: {conflict.remoteTrip.expenses?.length || 0}</div>
                      <div>Itinerary stops: {conflict.remoteTrip.planItems?.length || 0}</div>
                      <div>Research places: {conflict.remoteTrip.research?.length || 0}</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '8px' }}>
                      Removed from cloud storage on another device.
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => onResolve(conflict, 'keep_local')}
                >
                  Keep Local &amp; Upload
                </button>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => onResolve(conflict, 'use_remote')}
                >
                  {conflict.remoteTrip ? 'Use Cloud Copy' : 'Accept Cloud Deletion'}
                </button>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => onResolve(conflict, 'keep_both_copy')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Copy size={12} /> Keep Both Copies
                </button>
              </div>
            </div>
          ))
        )}

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
};

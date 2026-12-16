import React, { useState, useEffect, useRef } from 'react';
import { APP_VERSION } from '../types';
import {
  Cloud,
  LogOut,
  Settings as SettingsIcon,
  Coins,
  Plane,
  Undo2,
  Redo2,
  ChevronDown,
  Search,
  Menu,
  Check
} from 'lucide-react';
import { CloudSyncStatus } from '../context/FirebaseContext';
import { User } from 'firebase/auth';

interface HeaderProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  saveFlagVisible: boolean;
  syncStatus: { kind: string; text: string } | null;
  onOpenChangelog: () => void;
  onHomeClick: () => void;
  onOpenCurrencyConverter?: () => void;
  onOpenSettings?: () => void;
  onToggleMobileMenu?: () => void;
  onOpenCommandPalette?: () => void;
  user: User | null;
  cloudSyncStatus: CloudSyncStatus;
  pendingSyncCount?: number;
  conflictCount?: number;
  onOpenConflicts?: () => void;
  onRetrySync?: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  saveFlagVisible,
  syncStatus,
  onOpenChangelog,
  onHomeClick,
  onOpenCurrencyConverter,
  onOpenSettings,
  onToggleMobileMenu,
  onOpenCommandPalette,
  user,
  cloudSyncStatus,
  pendingSyncCount = 0,
  conflictCount = 0,
  onOpenConflicts,
  onRetrySync,
  onSignInGoogle,
  onSignOut
}) => {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the account menu on outside click or Escape
  useEffect(() => {
    if (!showUserMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setShowUserMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowUserMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showUserMenu]);

  const syncInfo = (() => {
    switch (cloudSyncStatus) {
      case 'synced':
        return { text: 'Synchronised', color: '#b9d7ca', pulse: false, action: undefined as (() => void) | undefined };
      case 'syncing':
        return { text: 'Synchronising…', color: 'var(--brass)', pulse: true, action: undefined };
      case 'pending':
        return {
          text: pendingSyncCount > 0 ? `Pending sync (${pendingSyncCount})` : 'Local changes pending',
          color: '#e6c37a',
          pulse: false,
          action: onRetrySync
        };
      case 'conflict':
        return {
          text: conflictCount > 0 ? `Conflict requires attention (${conflictCount})` : 'Conflict requires attention',
          color: '#f2b880',
          pulse: true,
          action: onOpenConflicts
        };
      case 'offline':
        return {
          text: pendingSyncCount > 0 ? `Offline · ${pendingSyncCount} pending` : 'Offline',
          color: '#bdc8d5',
          pulse: false,
          action: undefined
        };
      case 'error':
        return { text: 'Sync failed — retry', color: '#f09a90', pulse: false, action: onRetrySync };
      default:
        return { text: 'Local only', color: '#d4bd8e', pulse: false, action: undefined };
    }
  })();

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Traveler';

  return (
    <header className="app-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {onToggleMobileMenu && (
          <button
            type="button"
            className="hdr-btn hdr-mobile-menu-btn"
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            title="Open navigation menu"
          >
            <Menu size={16} />
          </button>
        )}
        {/* Brand */}
        <div
          className="wordmark"
          onClick={onHomeClick}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onHomeClick()}
          role="button"
          tabIndex={0}
          title="Return to Trip Planner Dashboard"
        >
          <div className="wordmark-title"><Plane size={19} strokeWidth={1.8} /> Trip Planner</div>
          <small>Travel Command Centre</small>
        </div>
      </div>

      <div className="hdr-deck">
        <div className="hdr-row">
          {onOpenCommandPalette && (
            <button
              type="button"
              className="hdr-btn"
              onClick={onOpenCommandPalette}
              title="Search across all trips, flights, wallet & reservations (Ctrl+K)"
            >
              <Search size={14} strokeWidth={1.75} />
              <span>Search</span>
            </button>
          )}
          {/* Account */}
          {user ? (
            <div className="hdr-menu-wrap" ref={menuRef}>
              <button
                type="button"
                className="hdr-btn"
                onClick={() => setShowUserMenu(v => !v)}
                aria-haspopup="menu"
                aria-expanded={showUserMenu}
                title={`Signed in as ${user.email}`}
              >
                <span className="hdr-avatar">{displayName.charAt(0).toUpperCase()}</span>
                <span className="hdr-name">{displayName}</span>
                <ChevronDown size={13} strokeWidth={1.75} />
              </button>

              {showUserMenu && (
                <div className="hdr-menu" role="menu">
                  <div className="hdr-menu-eyebrow">Cloud profile</div>
                  <div className="hdr-menu-name">{user.displayName || 'Travel Explorer'}</div>
                  <div className="hdr-menu-email">{user.email}</div>
                  <div className="hdr-menu-status" style={{ color: syncInfo.color }}>
                    <Cloud size={14} strokeWidth={1.75} />
                    <span>{syncInfo.text}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--red)' }}
                    onClick={() => {
                      setShowUserMenu(false);
                      onSignOut();
                    }}
                  >
                    <LogOut size={13} strokeWidth={1.75} /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="hdr-btn primary"
              onClick={onSignInGoogle}
              title="Connect Google. Sign-in alone will not overwrite cloud trips."
            >
              <Cloud size={14} strokeWidth={1.75} />
              <span>Cloud Login</span>
            </button>
          )}

          {/* Undo / Redo */}
          <div className="hdr-seg" role="group" aria-label="History">
            <button type="button" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
              <Undo2 size={14} strokeWidth={1.75} />
            </button>
            <button type="button" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
              <Redo2 size={14} strokeWidth={1.75} />
            </button>
          </div>

          {onOpenCurrencyConverter && (
            <button type="button" className="hdr-btn hdr-currency" onClick={onOpenCurrencyConverter} title="Currency converter & calculator">
              <Coins size={14} strokeWidth={1.75} />
              <span>Currency</span>
            </button>
          )}

          <button type="button" className="hdr-btn version" onClick={onOpenChangelog} title="Version history & release notes">
            v{APP_VERSION}
          </button>

          {onOpenSettings && (
            <button type="button" className="hdr-btn settings" onClick={onOpenSettings} title="Settings: preferences, backups, GitHub sync, trash & activity log">
              <SettingsIcon size={14} strokeWidth={1.75} />
              <span>Settings</span>
            </button>
          )}

        </div>

        {/* Status strip */}
        <div className="hdr-status" role="status" aria-live="polite">
          {syncInfo.action ? (
            <button
              type="button"
              onClick={syncInfo.action}
              className="item"
              style={{
                background: 'transparent',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                textDecoration: 'underline',
                textUnderlineOffset: '2px'
              }}
              title="Click to inspect or retry cloud synchronisation"
            >
              <span className={`hdr-dot ${syncInfo.pulse ? 'pulse' : ''}`} style={{ background: syncInfo.color }} />
              <span style={{ color: syncInfo.color, fontWeight: 600 }}>{syncInfo.text}</span>
            </button>
          ) : (
            <span className="item">
              <span className={`hdr-dot ${syncInfo.pulse ? 'pulse' : ''}`} style={{ background: syncInfo.color }} />
              <span style={{ color: syncInfo.color, fontWeight: 600 }}>{syncInfo.text}</span>
            </span>
          )}
          <span className="sep">·</span>
          <span className={saveFlagVisible ? 'ok' : ''} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            {saveFlagVisible ? <><Check size={11} strokeWidth={2} /><span>Saved</span></> : 'Auto-saved'}
          </span>
          {syncStatus?.text && (
            <>
              <span className="sep">·</span>
              <span className={syncStatus.kind === 'error' ? 'err' : ''}>{syncStatus.text}</span>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

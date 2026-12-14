import React from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { STORAGE_KEY } from '../utils/storage';
import { sanitizeSettingsForExport } from '../utils/security';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : 'An unexpected interface error occurred.';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown) {
    console.error('Application ErrorBoundary caught an error:', error);
  }

  handleEmergencyExport = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.settings) {
        parsed.settings = sanitizeSettingsForExport(parsed.settings);
      }
      const blob = new Blob([JSON.stringify(parsed, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trip-planner-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Emergency export failed:', e);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg, #f7f3eb)',
          color: 'var(--ink, #172334)',
          padding: '24px'
        }}
      >
        <div
          style={{
            maxWidth: '520px',
            width: '100%',
            background: 'var(--paper, #fbf9f4)',
            border: '1px solid var(--line, #e2d9ca)',
            borderRadius: '10px',
            padding: '28px',
            boxShadow: '0 12px 32px rgba(23, 35, 52, 0.08)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
            <AlertTriangle size={20} style={{ color: 'var(--brass-dark, #9c6f38)' }} />
            <h1 style={{ margin: 0, fontSize: '20px', fontFamily: 'var(--font-display, Georgia, serif)' }}>
              Trip Planner encountered a display issue
            </h1>
          </div>
          <p style={{ fontSize: '13.5px', lineHeight: 1.55, color: 'var(--ink-soft, #546170)', marginBottom: '14px' }}>
            Your travel ledger remains safely stored in local browser storage. You can reload the workspace or download a clean emergency backup before refreshing.
          </p>
          {this.state.errorMessage && (
            <div
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '11.5px',
                background: 'var(--cream, #f2ece1)',
                border: '1px solid var(--line, #e2d9ca)',
                borderRadius: '6px',
                padding: '10px 12px',
                marginBottom: '18px',
                wordBreak: 'break-word',
                color: 'var(--ink-soft, #546170)'
              }}
            >
              {this.state.errorMessage.slice(0, 240)}
            </div>
          )}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.location.reload()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <RefreshCw size={14} /> Reload Workspace
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={this.handleEmergencyExport}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Download size={14} /> Download Safe Local Backup
            </button>
          </div>
        </div>
      </div>
    );
  }
}

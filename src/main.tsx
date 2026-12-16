import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { FirebaseProvider } from './context/FirebaseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import './utility-bridge.css';
import './editorial.css';
import './mobile.css';
import './dnd.css';
import './mono-icons.css';

(window as any).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

const isCrossOriginScriptError = (msg?: string | Event, filename?: string): boolean => {
  if (msg !== 'Script error.') return false;
  if (!filename) return true;
  try {
    return !String(filename).startsWith(window.location.origin);
  } catch {
    return true;
  }
};

window.addEventListener(
  'error',
  (event) => {
    const target = event.target as HTMLScriptElement | null;
    if (target && target.tagName === 'SCRIPT' && target.src?.includes('maps.googleapis.com')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.dispatchEvent(new CustomEvent('gmp-load-error'));
      return true;
    }
    if (isCrossOriginScriptError(event.message, event.filename)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    }
  },
  true
);

window.onerror = (message, source) => {
  if (isCrossOriginScriptError(message, source)) {
    return true;
  }
  return false;
};

window.addEventListener(
  'unhandledrejection',
  (event) => {
    const reason = event.reason;
    const msg = (reason && (reason as any).message) || String(reason || '');
    if (
      msg === 'Script error.' ||
      msg.includes('Google Maps') ||
      msg.includes('maps.googleapis.com') ||
      msg.includes('OverQuotaMapError')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.dispatchEvent(new CustomEvent('gmp-load-error'));
    }
  },
  true
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <FirebaseProvider>
        <App />
      </FirebaseProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

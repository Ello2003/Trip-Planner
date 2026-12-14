import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { AppState } from '../types';
import { runGlobalSearch, type GlobalSearchResult, type SearchResultKind } from '../utils/globalSearch';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  Search,
  X,
  Plane,
  Hotel,
  Train,
  UserCheck,
  WalletCards,
  ShieldAlert,
  Award,
  Calendar,
  CheckSquare,
  Luggage,
  ShieldCheck,
  Sunrise,
  Inbox,
  Compass,
  Plus,
  FileDown,
  ArrowRight,
  MapPin,
  BookOpen,
  BarChart3,
  Archive,
  Sparkles,
  Receipt
} from 'lucide-react';

interface CommandPaletteModalProps {
  state: AppState;
  onClose: () => void;
  onSelectDashTab: (tab: DashNavTab) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onNewTrip: () => void;
  onOpenSettings: () => void;
}

type CategoryFilter = 'all' | 'trips' | 'research' | 'bookings' | 'journal_atlas' | 'tasks_finance' | 'profile_wallet';

const CATEGORY_KINDS: Record<CategoryFilter, SearchResultKind[] | undefined> = {
  all: undefined,
  trips: ['trip', 'plan_item', 'packing_item', 'packing_template'],
  research: ['research_item', 'research_collection'],
  bookings: ['reservation', 'flight', 'transport', 'inbox'],
  journal_atlas: ['destination', 'journal'],
  tasks_finance: ['task', 'expense'],
  profile_wallet: ['traveller', 'wallet_doc', 'requirement', 'loyalty']
};

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  state,
  onClose,
  onSelectDashTab,
  onOpenTrip,
  onNewTrip,
  onOpenSettings
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => runGlobalSearch(state, query, { limit: 30, kinds: CATEGORY_KINDS[category] }),
    [state, query, category]
  );

  const quickActions: { id: string; label: string; sub: string; icon: React.ReactNode; run: () => void }[] = useMemo(
    () => [
      {
        id: 'qa-new-trip',
        label: 'Create a New Trip',
        sub: 'Open new trip boarding pass dialog',
        icon: <Plus size={15} />,
        run: () => { onClose(); onNewTrip(); }
      },
      {
        id: 'qa-start-research',
        label: 'Start Research / Compare Alternatives',
        sub: 'Open Discover & Research library, collections & comparison matrix',
        icon: <Compass size={15} />,
        run: () => { onClose(); onSelectDashTab('discover'); }
      },
      {
        id: 'qa-add-task',
        label: 'Add Task or Review Reminders',
        sub: 'Open Tasks & In-App Reminders workspace',
        icon: <CheckSquare size={15} />,
        run: () => { onClose(); onSelectDashTab('tasks'); }
      },
      {
        id: 'qa-journal-draft',
        label: 'Create Journal Entry / View Memories',
        sub: 'Open Travel Journal, photo library & retrospectives',
        icon: <BookOpen size={15} />,
        run: () => { onClose(); onSelectDashTab('journal'); }
      },
      {
        id: 'qa-finance',
        label: 'Record Expense / Open Finance Intelligence',
        sub: 'Actual vs committed vs estimated spend, budgets & currencies',
        icon: <BarChart3 size={15} />,
        run: () => { onClose(); onSelectDashTab('charts'); }
      },
      {
        id: 'qa-assistant',
        label: 'Open Travel Assistant',
        sub: 'Ask grounded questions across all workspaces with 6-tier evidence',
        icon: <Sparkles size={15} />,
        run: () => { onClose(); onSelectDashTab('assistant'); }
      },
      {
        id: 'qa-profile',
        label: 'Open Travel Profile & Personal Insights',
        sub: 'Explicit preferences, inferred signals & travel analytics',
        icon: <UserCheck size={15} />,
        run: () => { onClose(); onSelectDashTab('travellers'); }
      },
      {
        id: 'qa-wallet',
        label: 'Open Travel Wallet',
        sub: 'Passports, visas, loyalty cards, emergency contacts & Trip Wallet',
        icon: <WalletCards size={15} />,
        run: () => { onClose(); onSelectDashTab('wallet'); }
      },
      {
        id: 'qa-travel-day',
        label: 'Open Travel Day Command Centre',
        sub: 'Mobile-first departure timeline, references & contacts',
        icon: <Sunrise size={15} />,
        run: () => { onClose(); onSelectDashTab('travel_day'); }
      },
      {
        id: 'qa-calendar',
        label: 'Open Travel Calendar',
        sub: 'Monthly, weekly, daily & timeline view with conflict detection',
        icon: <Calendar size={15} />,
        run: () => { onClose(); onSelectDashTab('calendar'); }
      },
      {
        id: 'qa-readiness',
        label: 'Open Trip Readiness Centre',
        sub: '12-dimension readiness score, mandatory checks & warnings',
        icon: <ShieldCheck size={15} />,
        run: () => { onClose(); onSelectDashTab('readiness'); }
      },
      {
        id: 'qa-flights',
        label: 'Open Flights & Transport Centre',
        sub: 'Multi-leg flights, layovers & rail transfers',
        icon: <Plane size={15} />,
        run: () => { onClose(); onSelectDashTab('flights_transport'); }
      },
      {
        id: 'qa-inbox',
        label: 'Open Travel Inbox',
        sub: 'Upload or paste booking confirmations',
        icon: <Inbox size={15} />,
        run: () => { onClose(); onSelectDashTab('inbox'); }
      },
      {
        id: 'qa-atlas',
        label: 'Open Travel Atlas',
        sub: 'World map, visited countries/cities & destination profiles',
        icon: <MapPin size={15} />,
        run: () => { onClose(); onSelectDashTab('atlas'); }
      },
      {
        id: 'qa-archive',
        label: 'Open Trip Archive',
        sub: 'Completed journeys, retrospective notes & safe trip reuse',
        icon: <Archive size={15} />,
        run: () => { onClose(); onSelectDashTab('archive'); }
      },
      {
        id: 'qa-sharing',
        label: 'Trip Sharing & Companions',
        sub: 'Export privacy-filtered companion packages',
        icon: <FileDown size={15} />,
        run: () => { onClose(); onSelectDashTab('sharing'); }
      },
      {
        id: 'qa-settings',
        label: 'Open Settings, Privacy & ZIP Backup',
        sub: 'Intelligence controls, automation rules & full archive backup',
        icon: <Compass size={15} />,
        run: () => { onClose(); onOpenSettings(); }
      }
    ],
    [onClose, onNewTrip, onOpenSettings, onSelectDashTab]
  );

  const handleSelectResult = (res: GlobalSearchResult) => {
    onClose();
    if (res.targetTripId) {
      onOpenTrip(res.targetTripId, res.targetTripTab || 'budget');
    } else if (res.targetDashTab) {
      onSelectDashTab(res.targetDashTab);
    }
  };

  const activeListLength = query.trim() ? results.length : quickActions.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, category]);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(prev => (activeListLength > 0 ? (prev + 1) % activeListLength : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(prev => (activeListLength > 0 ? (prev - 1 + activeListLength) % activeListLength : 0));
      } else if (e.key === 'Enter' && activeListLength > 0) {
        e.preventDefault();
        if (query.trim()) {
          const item = results[activeIndex];
          if (item) handleSelectResult(item);
        } else {
          const qa = quickActions[activeIndex];
          if (qa) qa.run();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, activeListLength, activeIndex, query, results, quickActions]);

  const iconForKind = (kind: GlobalSearchResult['kind']) => {
    switch (kind) {
      case 'flight': return <Plane size={15} />;
      case 'transport': return <Train size={15} />;
      case 'reservation': return <Hotel size={15} />;
      case 'traveller': return <UserCheck size={15} />;
      case 'wallet_doc': return <WalletCards size={15} />;
      case 'requirement': return <ShieldAlert size={15} />;
      case 'loyalty': return <Award size={15} />;
      case 'inbox': return <Inbox size={15} />;
      case 'task': return <CheckSquare size={15} />;
      case 'packing_template':
      case 'packing_item': return <Luggage size={15} />;
      case 'destination': return <MapPin size={15} />;
      case 'journal': return <BookOpen size={15} />;
      case 'expense': return <Receipt size={15} />;
      default: return <Compass size={15} />;
    }
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Global Search and Command Palette"
      onClick={onClose}
    >
      <div className="modal-box wide cmd-palette-box" onClick={e => e.stopPropagation()}>
        <div className="cmd-palette-head">
          <Search size={18} strokeWidth={1.8} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search trips, research, destinations, journals, bookings, expenses, packing, tasks…"
            aria-label="Global search query"
          />
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close search">
            <X size={16} />
          </button>
        </div>

        {/* Category Filter Bar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px',
            padding: '8px 14px',
            borderBottom: '1px solid var(--line)',
            background: 'var(--paper)'
          }}
        >
          {(
            [
              ['all', 'All'],
              ['trips', 'Trips & Packing'],
              ['research', 'Research'],
              ['bookings', 'Bookings & Flights'],
              ['journal_atlas', 'Atlas & Journal'],
              ['tasks_finance', 'Tasks & Expenses'],
              ['profile_wallet', 'Profile & Wallet (Masked)']
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategory(id)}
              style={{
                padding: '4px 9px',
                fontSize: '11px',
                borderRadius: '6px',
                border: '1px solid var(--line)',
                background: category === id ? 'var(--navy)' : 'var(--paper-raised)',
                color: category === id ? 'var(--paper)' : 'var(--ink)',
                cursor: 'pointer'
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="cmd-palette-body">
          {!query.trim() ? (
            <div>
              <div className="cmd-section-label">
                Quick Actions &amp; Navigation · ↑↓ to navigate, Enter to open
              </div>
              <div className="cmd-list">
                {quickActions.map((qa, idx) => (
                  <button
                    key={qa.id}
                    type="button"
                    className="cmd-row"
                    style={idx === activeIndex ? { background: 'var(--paper-warm)' } : undefined}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={qa.run}
                  >
                    <span className="cmd-row-icon">{qa.icon}</span>
                    <span className="cmd-row-main">
                      <strong>{qa.label}</strong>
                      <small>{qa.sub}</small>
                    </span>
                    <ArrowRight size={14} className="cmd-row-arrow" />
                  </button>
                ))}
              </div>
            </div>
          ) : results.length === 0 ? (
            <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
              No records match “{query}”. Sensitive passport/ID and loyalty numbers are excluded from search for privacy.
            </div>
          ) : (
            <div>
              <div className="cmd-section-label">
                {results.length} matching record{results.length === 1 ? '' : 's'} · Sensitive numbers masked
              </div>
              <div className="cmd-list">
                {results.map((r, idx) => (
                  <button
                    key={r.id}
                    type="button"
                    className="cmd-row"
                    style={idx === activeIndex ? { background: 'var(--paper-warm)' } : undefined}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelectResult(r)}
                  >
                    <span className="cmd-row-icon">{iconForKind(r.kind)}</span>
                    <span className="cmd-row-main">
                      <strong>{r.title}</strong>
                      <small>{r.subtitle}</small>
                    </span>
                    <ArrowRight size={14} className="cmd-row-arrow" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

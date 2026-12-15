import React from 'react';
import {
  Compass,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckSquare,
  Inbox,
  TicketCheck,
  PlaneTakeoff,
  UserCheck,
  WalletCards,
  ShieldAlert,
  ShieldCheck,
  Sunrise,
  Award,
  Share2,
  Map as MapIcon,
  BookOpen,
  BarChart3,
  Luggage,
  Sparkles,
  Settings as SettingsIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Archive,
  X
} from 'lucide-react';
import type { DashNavTab } from '../utils/uiPrefs';

export interface SidebarCounts {
  inboxPending: number;
  reservationsActive: number;
  upcomingFlights: number;
  expiringDocs: number;
  insightsCount: number;
  upcomingTrips: number;
  openTasks: number;
  activeReminders: number;
  archiveCount?: number;
  financeWarnings?: number;
}

interface SidebarProps {
  activeDashTab: DashNavTab;
  activeTripId: string | null;
  activeTripName?: string | null;
  collapsed: boolean;
  mobileOpen: boolean;
  counts: SidebarCounts;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectDashTab: (tab: DashNavTab) => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  onReturnToActiveTrip?: () => void;
}

interface NavItem {
  id: DashNavTab;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeDashTab,
  activeTripId,
  activeTripName,
  collapsed,
  mobileOpen,
  counts,
  onToggleCollapse,
  onCloseMobile,
  onSelectDashTab,
  onOpenSettings,
  onOpenCommandPalette,
  onReturnToActiveTrip
}) => {
  const groups: NavGroup[] = [
    {
      heading: 'Overview',
      items: [
        { id: 'trips', label: 'Command Centre', icon: <Compass size={16} strokeWidth={1.8} /> },
        { id: 'travel_day', label: 'Travel Day', icon: <Sunrise size={16} strokeWidth={1.8} /> }
      ]
    },
    {
      heading: 'Travel',
      items: [
        { id: 'calendar', label: 'Travel Calendar', icon: <Calendar size={16} strokeWidth={1.8} /> },
        { id: 'discover', label: 'Discover & Research', icon: <Search size={16} strokeWidth={1.8} /> },
        { id: 'master_itinerary', label: 'Master Itinerary', icon: <CalendarClock size={16} strokeWidth={1.8} /> },
        { id: 'inbox', label: 'Travel Inbox', icon: <Inbox size={16} strokeWidth={1.8} />, badge: counts.inboxPending },
        { id: 'reservations', label: 'Reservations', icon: <TicketCheck size={16} strokeWidth={1.8} />, badge: counts.reservationsActive },
        { id: 'flights_transport', label: 'Flights & Transport', icon: <PlaneTakeoff size={16} strokeWidth={1.8} />, badge: counts.upcomingFlights }
      ]
    },
    {
      heading: 'Personal Travel',
      items: [
        { id: 'travellers', label: 'Traveller Profiles', icon: <UserCheck size={16} strokeWidth={1.8} /> },
        { id: 'wallet', label: 'Document Wallet', icon: <WalletCards size={16} strokeWidth={1.8} />, badge: counts.expiringDocs },
        { id: 'requirements', label: 'Travel Requirements', icon: <ShieldAlert size={16} strokeWidth={1.8} /> },
        { id: 'loyalty', label: 'Loyalty & Clubs', icon: <Award size={16} strokeWidth={1.8} /> },
        { id: 'sharing', label: 'Sharing & Companions', icon: <Share2 size={16} strokeWidth={1.8} /> },
        { id: 'atlas', label: 'Travel Atlas', icon: <MapIcon size={16} strokeWidth={1.8} /> },
        { id: 'journal', label: 'Journal & Memories', icon: <BookOpen size={16} strokeWidth={1.8} /> },
        { id: 'archive', label: 'Trip Archive', icon: <Archive size={16} strokeWidth={1.8} />, badge: counts.archiveCount }
      ]
    },
    {
      heading: 'Management',
      items: [
        { id: 'readiness', label: 'Trip Readiness', icon: <ShieldCheck size={16} strokeWidth={1.8} /> },
        {
          id: 'tasks',
          label: 'Tasks & Reminders',
          icon: <CheckSquare size={16} strokeWidth={1.8} />,
          badge: counts.openTasks + counts.activeReminders
        },
        { id: 'packing', label: 'Packing & Prep', icon: <Luggage size={16} strokeWidth={1.8} /> },
        { id: 'charts', label: 'Travel Finance', icon: <BarChart3 size={16} strokeWidth={1.8} />, badge: counts.financeWarnings },
        { id: 'assistant', label: 'Travel Assistant', icon: <Sparkles size={16} strokeWidth={1.8} />, badge: counts.insightsCount }
      ]
    }
  ];

  const handleSelect = (tab: DashNavTab) => {
    onSelectDashTab(tab);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="rail-mobile-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`workspace-rail ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Primary application navigation"
      >
        <div className="rail-heading">
          <div className="rail-mark" aria-hidden="true">
            <Briefcase size={16} strokeWidth={1.8} />
          </div>
          {!collapsed && (
            <div>
              <span>EDITORIAL LEDGER</span>
              <strong>Trip Planner</strong>
            </div>
          )}
          <div className="rail-heading-actions">
            {!mobileOpen && (
              <button
                type="button"
                className="rail-collapse-btn"
                onClick={onToggleCollapse}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
              </button>
            )}
            {mobileOpen && (
              <button
                type="button"
                className="rail-mobile-close"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          className="rail-search-trigger"
          onClick={() => {
            onOpenCommandPalette();
            onCloseMobile();
          }}
          title="Search all trips, flights, documents & bookings (Ctrl+K / Cmd+K)"
        >
          <Search size={14} strokeWidth={1.9} />
          {!collapsed && (
            <>
              <span className="rail-search-label">Quick Search</span>
              <kbd className="rail-kbd">⌘K</kbd>
            </>
          )}
        </button>

        {activeTripId && activeTripName && !collapsed && (
          <div className="rail-context" style={{ marginBottom: '8px' }}>
            <span className="rail-label">ACTIVE TRIP</span>
            <button
              type="button"
              className="rail-trip-link"
              onClick={() => {
                onReturnToActiveTrip?.();
                onCloseMobile();
              }}
              title={`Viewing ${activeTripName}`}
            >
              <span className="rail-trip-dot" aria-hidden="true" />
              <span>{activeTripName}</span>
              <span className="rail-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        )}

        <div className="rail-scroll-area">
          {groups.map(group => (
            <div key={group.heading} className="rail-group">
              {!collapsed && <div className="rail-group-title">{group.heading}</div>}
              <nav className="rail-nav" aria-label={group.heading}>
                {group.items.map(item => {
                  const isActive = !activeTripId && activeDashTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={isActive ? 'active' : ''}
                      onClick={() => handleSelect(item.id)}
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <span className="rail-nav-icon">{item.icon}</span>
                      {!collapsed && <span className="rail-nav-label">{item.label}</span>}
                      {!collapsed && item.badge != null && item.badge > 0 && (
                        <span className="rail-badge">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

        <div className="rail-bottom">
          {!collapsed && (
            <div className="rail-stat">
              <strong>{counts.upcomingTrips}</strong>
              <span>upcoming trips</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            title="Application Settings"
          >
            <span className="rail-nav-icon">
              <SettingsIcon size={16} strokeWidth={1.8} />
            </span>
            {!collapsed && <span>Settings & Backup</span>}
          </button>
        </div>
      </aside>
    </>
  );
};

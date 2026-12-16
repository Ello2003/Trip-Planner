import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Globe,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { TRIP_TAB_LABELS, type Settings, type Trip } from '../types';
import {
  TRIP_CONTEXT_LINKS,
  buildBreadcrumbs,
  type AppRoute,
  type BreadcrumbSegment,
  type ResolvedRouteResult
} from '../utils/navigationArchitecture';
import { countryFlagForTrip, formatUserDate } from '../utils/helpers';
import type { DashNavTab } from '../utils/uiPrefs';
import { resolveTripSettings } from '../utils/settingsRegistry';

interface ContextualNavBarProps {
  route: AppRoute;
  activeTrip: Trip | null;
  originTripRecord: Trip | null;
  missingTripNotice: ResolvedRouteResult['missingTripNotice'];
  settings: Settings;
  detailLabel?: string | null;
  previousGlobalTab?: DashNavTab;
  onSelectGlobalTab: (dashTab: DashNavTab) => void;
  onOpenTrip: (tripId: string, tripTab?: string) => void;
  onNavigateTripWorkspace: (dashTab: DashNavTab, tripId: string, returnTripTab?: string) => void;
  onReturnToTrip: (tripId: string, tripTab?: string) => void;
  onDetachTripContext: () => void;
  onClearDetail?: () => void;
  onOpenTrash?: () => void;
  onDismissMissingNotice?: () => void;
}

export const ContextualNavBar: React.FC<ContextualNavBarProps> = ({
  route,
  activeTrip,
  originTripRecord,
  missingTripNotice,
  settings,
  detailLabel,
  previousGlobalTab,
  onSelectGlobalTab,
  onOpenTrip,
  onNavigateTripWorkspace,
  onReturnToTrip,
  onDetachTripContext,
  onClearDetail,
  onOpenTrash,
  onDismissMissingNotice
}) => {
  const breadcrumbs = buildBreadcrumbs({
    route,
    activeTrip,
    originTripRecord,
    detailLabel,
    previousGlobalTab
  });

  const anchoredTrip = activeTrip || originTripRecord;
  const hiddenSet = new Set(
    (settings.hiddenDashTabs || []).filter(id => id !== 'trips' && id !== 'settings')
  );
  const effectiveSettings = resolveTripSettings(settings, anchoredTrip);
  const disabledTripTabs = new Set(effectiveSettings.disabledTabs || []);

  const handleBreadcrumbClick = (seg: BreadcrumbSegment) => {
    if (!seg.action) return;
    if (seg.action.type === 'global_tab') {
      onSelectGlobalTab(seg.action.dashTab);
    } else if (seg.action.type === 'trip_detail') {
      onOpenTrip(seg.action.tripId, seg.action.tripTab);
    } else if (seg.action.type === 'clear_detail') {
      onClearDetail?.();
    }
  };

  // Show breadcrumbs everywhere except top-level Command Centre without detail
  const showBreadcrumbs =
    !(route.scope === 'global' && route.dashTab === 'trips' && !detailLabel);

  const showTripWorkspaceBanner =
    route.scope === 'trip_workspace' && Boolean(originTripRecord);

  const showTripQuickStrip = Boolean(anchoredTrip) && (route.scope === 'trip_detail' || route.scope === 'trip_workspace');

  if (!showBreadcrumbs && !showTripWorkspaceBanner && !missingTripNotice && !showTripQuickStrip) {
    return null;
  }

  const returnTab = route.originTrip?.tripTab || 'budget';
  const returnTabLabel = TRIP_TAB_LABELS[returnTab] || returnTab;

  return (
    <div className="contextual-nav-region" data-scope={route.scope}>
      {missingTripNotice && (
        <div
          className="contextual-missing-banner"
          role="alert"
        >
          <div className="contextual-missing-copy">
            <AlertTriangle size={16} strokeWidth={1.85} aria-hidden="true" />
            <div>
              <strong>
                {missingTripNotice.inTrash && missingTripNotice.trashedTripName
                  ? `"${missingTripNotice.trashedTripName}" was moved to Trash`
                  : 'Originating trip is unavailable'}
              </strong>
              <span>
                {missingTripNotice.inTrash
                  ? 'Restore it from Trash to resume full trip context, or continue in My Trips.'
                  : 'The requested trip could not be found. Your workspace remains safe without switching to another trip unexpectedly.'}
              </span>
            </div>
          </div>
          <div className="contextual-missing-actions">
            {missingTripNotice.inTrash && onOpenTrash && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={onOpenTrash}
              >
                <Trash2 size={13} strokeWidth={1.8} />
                <span>Open Trash</span>
              </button>
            )}
            <button
              type="button"
              className="btn-primary btn-sm"
              onClick={() => {
                onDismissMissingNotice?.();
                onSelectGlobalTab('trips');
              }}
            >
              <RotateCcw size={13} strokeWidth={1.8} />
              <span>Return to My Trips</span>
            </button>
          </div>
        </div>
      )}

      {showBreadcrumbs && (
        <nav className="editorial-breadcrumbs" aria-label="Breadcrumb">
          <ol className="editorial-breadcrumbs-list">
            {breadcrumbs.map((seg, idx) => (
              <li key={seg.id} className="editorial-breadcrumb-item">
                {idx > 0 && (
                  <ChevronRight
                    size={12}
                    strokeWidth={1.8}
                    className="editorial-breadcrumb-sep"
                    aria-hidden="true"
                  />
                )}
                {seg.isCurrent || !seg.action ? (
                  <span
                    className="editorial-breadcrumb-current"
                    aria-current={seg.isCurrent ? 'page' : undefined}
                  >
                    {seg.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="editorial-breadcrumb-link"
                    onClick={() => handleBreadcrumbClick(seg)}
                  >
                    {seg.label}
                  </button>
                )}
              </li>
            ))}
          </ol>

          {route.scope === 'global' && route.dashTab !== 'trips' && (
            <button
              type="button"
              className="contextual-global-back"
              onClick={() => onSelectGlobalTab('trips')}
            >
              <ArrowLeft size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>Command Centre</span>
            </button>
          )}
        </nav>
      )}

      {showTripWorkspaceBanner && originTripRecord && (
        <div
          className="persistent-trip-banner"
          role="region"
          aria-label={`Trip context: ${originTripRecord.name}`}
        >
          <div className="persistent-trip-meta">
            <div className="persistent-trip-kicker">
              Trip Context
            </div>
            <div className="persistent-trip-title-row">
              <strong className="persistent-trip-name">
                {countryFlagForTrip(originTripRecord) ? `${countryFlagForTrip(originTripRecord)} ` : ''}
                {originTripRecord.name}
              </strong>
              <span className="persistent-trip-dates tabular-nums">
                {originTripRecord.startDate
                  ? `${formatUserDate(originTripRecord.startDate, settings)}${
                      originTripRecord.endDate
                        ? ` – ${formatUserDate(originTripRecord.endDate, settings)}`
                        : ''
                    }`
                  : `${originTripRecord.year}`}
              </span>
            </div>
          </div>

          <div className="persistent-trip-actions">
            <button
              type="button"
              className="btn-ghost btn-sm contextual-detach-btn"
              onClick={onDetachTripContext}
              title="Switch this workspace to view all trips globally"
            >
              <Globe size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>View All Trips</span>
            </button>

            <button
              type="button"
              className="btn-primary btn-sm contextual-return-btn"
              onClick={() => onReturnToTrip(originTripRecord.id, returnTab)}
            >
              <ArrowLeft size={14} strokeWidth={1.9} aria-hidden="true" />
              <span>
                Back to {originTripRecord.name}
                {returnTab && returnTab !== 'budget' ? ` · ${returnTabLabel}` : ''}
              </span>
            </button>
          </div>
        </div>
      )}

      {showTripQuickStrip && anchoredTrip && (
        <nav
          className="trip-context-strip"
          aria-label={`${anchoredTrip.name} connected workspaces`}
        >
          {TRIP_CONTEXT_LINKS.filter(link => {
            if (link.kind === 'trip_tab') {
              return !disabledTripTabs.has(link.targetTab);
            }
            if (link.targetTab === 'settings') return true;
            return !hiddenSet.has(link.targetTab);
          }).map(link => {
            const isActive =
              link.kind === 'trip_tab'
                ? route.scope === 'trip_detail' && route.tripTab === link.targetTab
                : route.scope === 'trip_workspace' && route.dashTab === link.targetTab;

            return (
              <button
                key={link.id}
                type="button"
                className={`trip-context-link ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (link.kind === 'trip_tab') {
                    onOpenTrip(anchoredTrip.id, link.targetTab);
                  } else {
                    onNavigateTripWorkspace(
                      link.targetTab as DashNavTab,
                      anchoredTrip.id,
                      route.scope === 'trip_detail'
                        ? route.tripTab
                        : route.originTrip?.tripTab || link.defaultReturnTripTab
                    );
                  }
                }}
              >
                <span>{link.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};

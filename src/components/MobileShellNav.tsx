import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, BarChart3, Plus, Settings } from 'lucide-react';

interface MobileShellNavProps {
  active: 'trips' | 'charts' | 'settings';
  onTrips: () => void;
  onCharts: () => void;
  onNewTrip: () => void;
  onSettings: () => void;
}

export const MobileShellNav: React.FC<MobileShellNavProps> = ({
  active,
  onTrips,
  onCharts,
  onNewTrip,
  onSettings
}) => {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      if (y > lastY.current + 10 && y > 60) setHidden(true);
      else if (y < lastY.current - 8) setHidden(false);
      lastY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <nav
      className={`mobile-shell-nav ${hidden ? 'is-hidden' : ''}`}
      aria-label="Main navigation"
    >
      <button
        type="button"
        className={`shell-tab ${active === 'trips' ? 'active' : ''}`}
        onClick={onTrips}
      >
        <span className="shell-icon" aria-hidden="true">
          <Briefcase size={18} strokeWidth={1.8} />
        </span>
        <span>Trips</span>
      </button>
      <button
        type="button"
        className={`shell-tab ${active === 'charts' ? 'active' : ''}`}
        onClick={onCharts}
      >
        <span className="shell-icon" aria-hidden="true">
          <BarChart3 size={18} strokeWidth={1.8} />
        </span>
        <span>Finance</span>
      </button>
      <button
        type="button"
        className="shell-tab shell-fab"
        onClick={onNewTrip}
        aria-label="New trip"
      >
        <span className="shell-fab-circle" aria-hidden="true">
          <Plus size={18} strokeWidth={2.2} />
        </span>
        <span>New</span>
      </button>
      <button
        type="button"
        className={`shell-tab ${active === 'settings' ? 'active' : ''}`}
        onClick={onSettings}
      >
        <span className="shell-icon" aria-hidden="true">
          <Settings size={18} strokeWidth={1.8} />
        </span>
        <span>Settings</span>
      </button>
    </nav>
  );
};

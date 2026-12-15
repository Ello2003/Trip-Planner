import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Wallet,
  Search,
  Backpack,
  BarChart3,
  Check,
  FileText,
  Shirt,
  ShoppingBag
} from 'lucide-react';

const TAB_META: Record<string, { label: string; Icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }> = {
  plan:     { label: 'Plan',     Icon: CalendarDays },
  budget:   { label: 'Budget',   Icon: Wallet },
  research: { label: 'Research', Icon: Search },
  packing:  { label: 'Packing',  Icon: Backpack },
  charts:   { label: 'Charts',   Icon: BarChart3 },
  posttrip: { label: 'Visited',  Icon: Check },
  notes:    { label: 'Notes',    Icon: FileText },
  attire:   { label: 'Attire',   Icon: Shirt },
  hauls:    { label: 'Hauls',    Icon: ShoppingBag },
};

interface MobileBottomTabsProps {
  tabs: string[];
  active: string;
  onChange: (key: string) => void;
}

export const MobileBottomTabs: React.FC<MobileBottomTabsProps> = ({ tabs, active, onChange }) => {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      if (y > lastY.current + 10 && y > 60) {
        setHidden(true);
      } else if (y < lastY.current - 8) {
        setHidden(false);
      }
      lastY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!tabs.length) return null;

  return (
    <nav
      className={`mobile-bottom-tabs ${hidden ? 'is-hidden' : ''}`}
      aria-label="Trip sections"
    >
      {tabs.map(key => {
        const meta = TAB_META[key];
        const Icon = meta?.Icon;
        const label = meta?.label || key;
        return (
          <button
            key={key}
            type="button"
            className={`m-tab ${active === key ? 'active' : ''}`}
            onClick={() => onChange(key)}
          >
            <span className="m-icon" aria-hidden="true">
              {Icon ? <Icon size={16} strokeWidth={1.75} /> : null}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
};

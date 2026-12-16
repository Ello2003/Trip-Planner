import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Wallet,
  Search,
  Luggage,
  BarChart3,
  Check,
  FileText,
  Shirt,
  ShoppingBag,
  Circle,
  type LucideIcon
} from 'lucide-react';

const TAB_META: Record<string, { label: string; Icon: LucideIcon }> = {
  plan:     { label: 'Plan',     Icon: Calendar },
  budget:   { label: 'Budget',   Icon: Wallet },
  research: { label: 'Research', Icon: Search },
  packing:  { label: 'Packing',  Icon: Luggage },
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
        const meta = TAB_META[key] || { label: key, Icon: Circle };
        const Icon = meta.Icon;
        return (
          <button
            key={key}
            type="button"
            className={`m-tab ${active === key ? 'active' : ''}`}
            onClick={() => onChange(key)}
          >
            <span className="m-icon" aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon size={15} strokeWidth={1.75} />
            </span>
            <span>{meta.label}</span>
          </button>
        );
      })}
    </nav>
  );
};

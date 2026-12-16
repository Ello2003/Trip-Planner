import React from 'react';
import type { Settings, Trip } from '../types';
import { formatCurrencyAmount } from '../utils/currency';
import { getPortfolioBudgetTotals } from '../utils/budget';

interface KPIBoardProps {
  trips: Trip[];
  settings?: Settings;
}

export const KPIBoard: React.FC<KPIBoardProps> = ({ trips, settings }) => {
  const { currency, totalBudget, totalSpent, variance, upcomingCount } = getPortfolioBudgetTotals(trips, settings);

  return (
    <div className="kpi-board">
      <div className="kpi-cell">
        <div className="label">Total Budgeted</div>
        <div className="value" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {formatCurrencyAmount(totalBudget, currency, settings)}
        </div>
      </div>
      <div className="kpi-cell">
        <div className="label">Total Spent</div>
        <div className="value" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {formatCurrencyAmount(totalSpent, currency, settings)}
        </div>
      </div>
      <div className="kpi-cell">
        <div className="label">Variance</div>
        <div
          className={`value ${variance < 0 ? 'over' : 'under'}`}
          style={{ color: variance < 0 ? '#e0897c' : '#8fd6c3', fontVariantNumeric: 'tabular-nums' }}
        >
          {variance < 0 ? '-' : ''}
          {formatCurrencyAmount(Math.abs(variance), currency, settings)}
        </div>
      </div>
      <div className="kpi-cell">
        <div className="label">Trips Logged</div>
        <div className="value" style={{ fontVariantNumeric: 'tabular-nums' }}>{trips.length}</div>
      </div>
      <div className="kpi-cell">
        <div className="label">Upcoming</div>
        <div className="value" style={{ fontVariantNumeric: 'tabular-nums' }}>{upcomingCount}</div>
      </div>
    </div>
  );
};

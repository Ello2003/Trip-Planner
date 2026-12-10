import type { Trip } from '../types';

export interface ReadinessFactor {
  id: string;
  label: string;
  ready: boolean;
  weight: number;
  description: string;
}

export function calculateTripReadiness(trip: Trip): { score: number; factors: ReadinessFactor[] } {
  const excluded = new Set(trip.readinessExcludedChecks || []);

  const factors: ReadinessFactor[] = [
    {
      id: 'dates',
      label: 'Dates & Timeline',
      ready: Boolean(trip.startDate && trip.endDate),
      weight: 15,
      description: 'Trip start and end dates are specified'
    },
    {
      id: 'budget',
      label: 'Budget Setup',
      ready: Boolean(trip.budget > 0),
      weight: 15,
      description: 'Total target budget is configured'
    },
    {
      id: 'itinerary',
      label: 'Itinerary Activities',
      ready: (trip.planItems?.length || 0) > 0,
      weight: 15,
      description: 'At least one itinerary item or plan is added'
    },
    {
      id: 'packing',
      label: 'Packing List',
      ready: (trip.packingList?.length || 0) > 0,
      weight: 15,
      description: 'Packing checklist items are defined'
    },
    {
      id: 'luggage',
      label: 'Luggage Setup',
      ready: (trip.luggageBags?.length || 0) > 0,
      weight: 10,
      description: 'Luggage bags and allowances recorded'
    },
    {
      id: 'attire',
      label: 'Attire Ensembles',
      ready: (trip.outfits?.length || 0) > 0,
      weight: 10,
      description: 'Wardrobe outfits or daily attire planned'
    },
    {
      id: 'documents',
      label: 'Travel Documents',
      ready: Boolean(trip.mapEmbedUrl || trip.country),
      weight: 10,
      description: 'Destination or reference links attached'
    },
    {
      id: 'notes',
      label: 'Field Guide & Notes',
      ready: Boolean(trip.notes || (trip.research?.length || 0) > 0),
      weight: 10,
      description: 'Practical notes or research saved'
    }
  ];

  const activeFactors = factors.filter(f => !excluded.has(f.id));
  if (activeFactors.length === 0) return { score: 100, factors };

  const totalPossibleWeight = activeFactors.reduce((acc, f) => acc + f.weight, 0);
  const earnedWeight = activeFactors.reduce((acc, f) => acc + (f.ready ? f.weight : 0), 0);

  const score = totalPossibleWeight > 0 ? Math.round((earnedWeight / totalPossibleWeight) * 100) : 0;
  return { score, factors };
}

export function getOutstandingTasks(trip: Trip): string[] {
  const tasks: string[] = [];
  if (!trip.startDate) tasks.push('Set trip start and end dates');
  if (!trip.budget || trip.budget <= 0) tasks.push('Define overall trip budget');
  if (!trip.planItems || trip.planItems.length === 0) tasks.push('Add initial itinerary or plan items');
  if (!trip.packingList || trip.packingList.length === 0) tasks.push('Create packing checklist');
  if (!trip.luggageBags || trip.luggageBags.length === 0) tasks.push('Specify luggage bags and weight allowances');
  if (!trip.outfits || trip.outfits.length === 0) tasks.push('Plan daily attire or outfits');
  if (!trip.research || trip.research.length === 0) tasks.push('Save initial research places');
  return tasks;
}

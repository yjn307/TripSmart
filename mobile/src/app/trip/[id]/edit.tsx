// Screen 16 — Edit trip (owner only; enforced on the server too).
import { router, useLocalSearchParams } from 'expo-router';
import { TripForm } from '@/components/TripForm';
import { Card, P, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';

export default function EditTrip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useAsync(async () => {
    const [trip, exp] = await Promise.all([api.getTrip(id), api.listExpenses(id)]);
    return { trip: trip.trip, hasExpenses: exp.expenses.length > 0 };
  }, [id], { onFocus: false });
  const trip = t.data?.trip;

  return (
    <Screen title="Edit trip">
      <StateView loading={t.loading} error={t.error} onRetry={t.reload}>
        {trip && trip.role !== 'owner' && <Card><P>Only the trip owner can edit these details.</P></Card>}
        {trip && trip.role === 'owner' && (
          <TripForm
            allowPast
            currencyLocked={t.data!.hasExpenses}
            initial={{
              title: trip.title,
              startDate: trip.startDate,
              endDate: trip.endDate,
              currency: trip.currency,
              budget: trip.budget ? String(trip.budget) : '',
              interests: trip.interests.length ? trip.interests : ['culture'],
              dailyActivityLimit: trip.dailyActivityLimit || 4,
              notes: trip.notes,
            }}
            submitLabel="Save changes"
            onSubmit={async (v) => {
              await api.updateTrip({
                tripId: id,
                title: v.title,
                startDate: v.startDate,
                endDate: v.endDate,
                currency: v.currency,
                budget: v.budget ? Number(v.budget) : 0,
                interests: v.interests,
                dailyActivityLimit: v.dailyActivityLimit,
                notes: v.notes,
              });
              router.back();
            }}
          />
        )}
      </StateView>
    </Screen>
  );
}

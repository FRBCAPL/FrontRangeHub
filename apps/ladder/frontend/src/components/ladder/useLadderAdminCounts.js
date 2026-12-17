import { useEffect, useState } from 'react';
import { supabaseDataService } from '@shared/services/services/supabaseDataService.js';
import { listPendingLadderPayments } from '@shared/services/services/ladderCreditService.js';
import { isOverdueMatch } from '@shared/components/admin/admin/OverdueMatchesManager.jsx';

const EMPTY = { payments: 0, forfeits: 0, overdue: 0 };

function paymentNeedsAttention(payment, selectedLadder) {
  if (payment?.type === 'match_reporting' && payment.ladderName !== selectedLadder) return false;
  return true;
}

export function useLadderAdminCounts(selectedLadder, refreshKey) {
  const [counts, setCounts] = useState(EMPTY);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const next = { ...EMPTY };
      try {
        const [payments, forfeits, matches] = await Promise.all([
          listPendingLadderPayments().catch(() => null),
          supabaseDataService.getPendingForfeitRequests().catch(() => null),
          supabaseDataService.getAllMatchesForLadder(selectedLadder).catch(() => null)
        ]);
        if (payments?.success) {
          next.payments = (payments.pendingPayments || []).filter((payment) => (
            paymentNeedsAttention(payment, selectedLadder)
          )).length;
        }
        if (forfeits?.success) {
          next.forfeits = (forfeits.requests || []).length;
        }
        if (matches?.success) {
          next.overdue = (matches.matches || []).filter(isOverdueMatch).length;
        }
      } catch (error) {
        console.error('Could not load admin counts', error);
      }
      if (!cancelled) setCounts(next);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [selectedLadder, refreshKey]);

  return counts;
}

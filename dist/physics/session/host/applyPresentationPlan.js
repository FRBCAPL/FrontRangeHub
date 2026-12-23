/**
 * Phase 4F.3 — map bridge presentation plans onto shipping tip/splash hooks.
 */
export const APPLY_PRESENTATION_PLAN_VERSION = '4f.3';

/**
 * @param {object} plan  frozen presentation plan from createPresentationBridge
 * @param {object} host
 * @param {(tipId: string, tip: string, opts?: object) => void} [host.offerTableTip]
 * @param {(lines: string[], tone?: string) => void} [host.showSplash]
 * @param {(notice: object) => void} [host.setFoulNotice]
 * @param {(decision: object) => void} [host.onDecision]
 * @param {(info: object) => void} [host.onGameTerminal]
 */
export function applyPresentationPlan(plan, host = {}) {
  if (!plan || !host) return { ok: false, reason: 'missing' };

  if (plan.kind === 'foul') {
    if (typeof host.offerTableTip === 'function' && plan.tipId) {
      host.offerTableTip(plan.tipId, plan.tip, { repeat: plan.repeat !== false });
    }
    const reason = plan.foulReason || plan.tip || 'That shot was a foul';
    const options = plan.handLine || plan.optionsLine || null;
    const splashLabel = (plan.splashPrimary && plan.splashPrimary !== 'Foul')
      ? plan.splashPrimary
      : reason;
    if (typeof host.showSplash === 'function') {
      // Big foul label, then reason / incoming options on the follow-up splash.
      const follow = options
        ? { text: `${reason} — ${options}`, tone: 'foulReason' }
        : (splashLabel !== reason ? { text: reason, tone: 'foulReason' } : null);
      host.showSplash([splashLabel], 'foul', follow || undefined);
    }
    if (typeof host.setFoulNotice === 'function') {
      const fouledSeat = Number(plan.fouledPlayer) === 2 ? 2 : (
        Number(plan.fouledPlayer) === 1 ? 1 : null
      );
      host.setFoulNotice({
        headline: plan.headline || 'Foul',
        short: plan.splashPrimary || reason,
        foulReason: reason,
        detail: plan.tip || reason,
        handLine: options,
        optionsLine: options,
        // Seat that committed the foul (HUD foul chip / consecutive foul label).
        ...(fouledSeat != null ? { player: fouledSeat } : {})
      });
    }
    return { ok: true, kind: 'foul' };
  }

  if (plan.kind === 'warning') {
    if (typeof host.offerTableTip === 'function' && plan.tipId) {
      host.offerTableTip(plan.tipId, plan.tip, { repeat: true });
    }
    if (typeof host.showSplash === 'function') {
      host.showSplash([plan.tip || 'Warning'], 'warn');
    }
    return { ok: true, kind: 'warning' };
  }

  if (plan.kind === 'info') {
    if (typeof host.offerTableTip === 'function' && plan.tipId) {
      host.offerTableTip(plan.tipId, plan.tip, { repeat: plan.repeat !== false });
    }
    // Turn-switch (and similar) use splash so the seat change is obvious after a dry break.
    if (typeof host.showSplash === 'function' && plan.splashPrimary) {
      const follow = plan.splashFollow
        ? { text: plan.splashFollow, tone: plan.tone || 'turn' }
        : undefined;
      host.showSplash([plan.splashPrimary], plan.tone || 'turn', follow);
    }
    return { ok: true, kind: 'info' };
  }

  if (plan.kind === 'game-terminal' || plan.kind === 'game-complete' || plan.kind === 'match-complete') {
    if (typeof host.onGameTerminal === 'function') {
      host.onGameTerminal(plan);
    }
    // Announce on game-terminal (each rack) and match-complete (series clinch).
    // Skip duplicate splash on bare game-complete — same rack already announced.
    if (
      typeof host.showSplash === 'function'
      && (plan.kind === 'game-terminal' || plan.kind === 'match-complete')
    ) {
      const line = plan.tip || plan.reason || (plan.kind === 'match-complete' ? 'Match complete' : 'Game complete');
      host.showSplash([line], 'win');
    }
    return { ok: true, kind: plan.kind };
  }

  if (plan.kind === 'decision-card') {
    if (typeof host.onDecision === 'function') {
      host.onDecision(plan.decision);
    }
    return { ok: true, kind: 'decision-card' };
  }

  return { ok: true, kind: plan.kind || 'unknown', ignored: true };
}

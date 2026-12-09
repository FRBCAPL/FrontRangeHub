export class VcCommandError extends Error {
  constructor(message, { flagged = false, matchIds = [] } = {}) {
    super(message);
    this.name = 'VcCommandError';
    this.flagged = flagged;
    this.matchIds = matchIds;
  }
}

export function refuse(message, opts) {
  throw new VcCommandError(message, opts);
}

export const DISCIPLINE_LABEL = {
  eightball: '8-Ball',
  nineball: '9-Ball',
  tenball: '10-Ball',
  onepocket: 'One Pocket',
  straightpool: 'Straight Pool'
};

export const DISCIPLINE_ORDER = ['eightball', 'nineball', 'tenball', 'onepocket', 'straightpool'];

export const MODE_LABEL = {
  solo_cpu: 'vs Computer',
  local_h2h: 'Local H2H',
  online_private: 'Online'
};

export const MODE_FILTERS = [
  ['all', 'All Modes'],
  ['solo_cpu', 'vs Computer'],
  ['local_h2h', 'Local'],
  ['online_private', 'Online']
];

export function filterByMode(rows, mode) {
  return mode === 'all' ? rows : rows.filter((r) => r.mode === mode);
}

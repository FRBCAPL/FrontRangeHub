const STORAGE_KEY = 'frph-live-ladder-backups';
const MAX_PER_LADDER = 8;

function readAll() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function listLadderBackups(ladderName) {
  return readAll()
    .filter((item) => item.ladderName === ladderName)
    .sort((a, b) => new Date(b.backupDate) - new Date(a.backupDate));
}

export function getLadderBackup(id) {
  return readAll().find((item) => item.id === id) || null;
}

export function latestLadderBackupDate() {
  const items = readAll();
  if (!items.length) return null;
  return items
    .map((item) => item.backupDate)
    .sort()
    .at(-1);
}

export function saveLadderBackup(snapshot) {
  const kept = [];
  const counts = {};
  const next = [snapshot, ...readAll().filter((item) => item.id !== snapshot.id)]
    .sort((a, b) => new Date(b.backupDate) - new Date(a.backupDate));

  next.forEach((item) => {
    const count = counts[item.ladderName] || 0;
    if (count >= MAX_PER_LADDER) return;
    counts[item.ladderName] = count + 1;
    kept.push(item);
  });

  writeAll(kept);
  return snapshot;
}

export function downloadLadderBackup(snapshot) {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${snapshot.ladderName}-ladder-${String(snapshot.backupDate).slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

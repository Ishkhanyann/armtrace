import {
  documentMatches,
  organization,
  type AppState,
  type Batch,
  type DisplayStatus,
  type Role,
} from '../domain/model';

export function issueLabel(batch: Batch) {
  if (documentMatches(batch) && ['customs', 'integrity'].includes(batch.status))
    return 'Սպասում է վերահսկողի որոշմանը';
  return batch.note || statusLabels[batch.status];
}

export function activityEntries(state: AppState) {
  return [
    ...state.batches.flatMap((batch) =>
      batch.events.map((event) => ({ ...event, batchId: batch.id })),
    ),
    ...state.transactions
      .filter((tx) => tx.batchId === '—' && tx.status === 'success')
      .map((tx) => ({
        id: tx.id,
        title: tx.title,
        date: tx.date,
        city: organization(tx.orgId).city,
        batchId: '—',
        hash: tx.hash,
        type: 'access' as const,
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

export const roleLabels: Record<Role, string> = {
  manufacturer: 'Արտադրող',
  logistics: 'Լոգիստիկ օպերատոր',
  admin: 'Վերահսկող',
  consumer: 'Գնորդ (խանութ)',
};
export const statusLabels: Record<DisplayStatus, string> = {
  ready: 'Պատրաստ է',
  in_transit: 'Ճանապարհին',
  customs: 'Մաքսային սպասում',
  integrity: 'Ստուգման կարիք',
  incident: 'Բաց խնդիր',
  delivered: 'Առաքված է',
  awaiting: 'Սպասում է ընդունման',
};
export const publicStatusLabels: Record<DisplayStatus, string> = {
  ...statusLabels,
  integrity: 'Լրացուցիչ ստուգում',
  incident: 'Առաքումը հետաձգված է',
};
// Explicit month names also work in browsers whose ICU build falls back to English.
const months = [
  'հունվ.',
  'փետր.',
  'մարտ',
  'ապր.',
  'մայիս',
  'հունիս',
  'հուլիս',
  'օգոս.',
  'սեպտ.',
  'հոկտ.',
  'նոյ.',
  'դեկտ.',
];
export function shortDate(value: string) {
  const date = new Date(value);
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}
export function dateTime(value: string) {
  const date = new Date(value);
  return `${date.getDate()} ${months[date.getMonth()]} · ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
export const shortHash = (value: string) => value.slice(0, 8) + '…' + value.slice(-6);

export function downloadBlob(
  content: BlobPart,
  filename: string,
  type = 'text/plain;charset=utf-8',
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function passportUrl(id: string) {
  return `${window.location.origin}${window.location.pathname}#/passport/${encodeURIComponent(id)}`;
}
export function parseBatchLookup(value: string) {
  const trimmed = value.trim();
  if (/^AT-\d{4}-\d{3,}$/.test(trimmed)) return trimmed;
  try {
    return decodeURIComponent(
      new URL(trimmed).hash.match(/^#\/passport\/(AT-\d{4}-\d{3,})$/)?.[1] ?? '',
    );
  } catch {
    return '';
  }
}

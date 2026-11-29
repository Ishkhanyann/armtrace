import { canTransfer, nextStop, organization, type Actor, type AppState } from '../domain/model';
import { issueLabel } from './format';

export type AttentionItem = {
  key: string;
  batchId: string;
  kind: 'incoming' | 'transfer' | 'issue';
  title: string;
  detail: string;
  page: 'transfers' | 'documents';
};

/** The overview and bell share the same actionable work for the current organization. */
export function attentionItems(state: AppState, actor: Actor): AttentionItem[] {
  if (actor.role === 'consumer' || !state.access[actor.orgId]) return [];
  return state.batches
    .flatMap((batch): AttentionItem[] => {
      const key = `${batch.id}:${batch.events.at(-1)!.id}`;
      if (actor.role === 'admin') {
        return ['customs', 'integrity', 'incident'].includes(batch.status)
          ? [
              {
                key,
                batchId: batch.id,
                kind: 'issue',
                title: issueLabel(batch),
                detail: `${batch.id} · ${batch.name}`,
                page: 'documents',
              },
            ]
          : [];
      }
      if (batch.transfer?.to === actor.orgId && !batch.note) {
        return [
          {
            key,
            batchId: batch.id,
            kind: 'incoming',
            title: batch.name,
            detail: `${batch.id} · ${organization(batch.custodianId).name}`,
            page: 'transfers',
          },
        ];
      }
      if (
        batch.custodianId === actor.orgId &&
        canTransfer(batch) &&
        state.access[nextStop(batch)!.organizationId]
      ) {
        return [
          {
            key,
            batchId: batch.id,
            kind: 'transfer',
            title: batch.name,
            detail: `${batch.id} · ${organization(nextStop(batch)!.organizationId).name}`,
            page: 'transfers',
          },
        ];
      }
      return [];
    })
    .sort((a, b) => Number(a.kind !== 'incoming') - Number(b.kind !== 'incoming'));
}

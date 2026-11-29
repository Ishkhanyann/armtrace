import { expect, it } from 'vitest';
import { executeCommand } from '../domain/model';
import { createSeed } from '../domain/seed';
import { attentionItems } from './attention';

it('shows the current organization work instead of unrelated network issues', async () => {
  const state = await createSeed();
  expect(
    attentionItems(state, { role: 'manufacturer', orgId: 'am-factory', connected: false }).map(
      (task) => task.batchId,
    ),
  ).toEqual(['AT-2026-001']);
  expect(attentionItems(state, { role: 'logistics', orgId: 'am-cargo', connected: false })).toEqual(
    [],
  );
  expect(
    attentionItems(state, { role: 'admin', orgId: 'controller', connected: true }).map(
      (task) => task.batchId,
    ),
  ).toEqual(['AT-2026-002', 'AT-2026-003', 'AT-2026-004']);
});

it('moves a signed handover from the sender task to the designated receiver task', async () => {
  const sender = { role: 'manufacturer', orgId: 'am-factory', connected: true } as const;
  const receiver = { role: 'logistics', orgId: 'am-cargo', connected: true } as const;
  const pending = executeCommand(
    await createSeed(),
    sender,
    { type: 'transfer', batchId: 'AT-2026-001' },
    { date: '2026-11-30T10:00:00Z', hash: `0x${'a'.repeat(64)}` },
  );
  expect(attentionItems(pending, sender)).toEqual([]);
  expect(attentionItems(pending, receiver)).toMatchObject([
    { batchId: 'AT-2026-001', kind: 'incoming', page: 'transfers' },
  ]);
  expect(
    attentionItems({ ...pending, access: { ...pending.access, 'am-cargo': false } }, receiver),
  ).toEqual([]);
});

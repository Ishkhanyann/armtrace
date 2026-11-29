import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppProvider, useApp } from './store';
import { STORAGE_KEY } from './domain/model';
import { createSeed } from './domain/seed';

function Probe() {
  const { state } = useApp();
  return <output>{state.access['de-store'] ? 'active' : 'disabled'}</output>;
}
beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    clear: () => entries.clear(),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('applies changes from another tab immediately without writing its old state back', async () => {
  const seed = await createSeed();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
  await screen.findByText('active');
  const updated = { ...seed, access: { ...seed.access, 'de-store': false } };
  const raw = JSON.stringify(updated);
  act(() => {
    localStorage.setItem(STORAGE_KEY, raw);
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: raw }));
  });
  await waitFor(() => expect(screen.getByText('disabled')).toBeInTheDocument());
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).access['de-store']).toBe(false);
});

import { type Page } from '@playwright/test';

export const accountNames = {
  manufacturer: 'Արեգ Տեքստիլ',
  logistics: 'Արարատ Լոգիստիկ',
  admin: 'ArmTrace Control',
  consumer: 'Tbilisi Concept',
};

export async function installMetaMask(page: Page) {
  await page.addInitScript(() => {
    const listeners = new Map<string, Set<(value: unknown) => void>>();
    let accounts = ['0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'];
    const provider = {
      isMetaMask: true,
      request: async ({ method }: { method: string }) => {
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') return accounts;
        throw new Error(`Unexpected wallet request: ${method}`);
      },
      on(event: string, listener: (value: unknown) => void) {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event)!.add(listener);
      },
      removeListener(event: string, listener: (value: unknown) => void) {
        listeners.get(event)?.delete(listener);
      },
      changeAccounts(next: string[]) {
        accounts = next;
        listeners.get('accountsChanged')?.forEach((listener) => listener(accounts));
      },
    };
    window.addEventListener('eip6963:requestProvider', () => {
      window.dispatchEvent(
        new CustomEvent('eip6963:announceProvider', {
          detail: { info: { rdns: 'io.metamask' }, provider },
        }),
      );
    });
    Object.defineProperty(window, 'ethereum', { value: provider });
  });
}

export async function signIn(page: Page, role: keyof typeof accountNames = 'manufacturer') {
  await page.getByRole('button', { name: 'Միացնել MetaMask-ը', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(accountNames[role]) }).click();
}

export async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Դուրս գալ', exact: true }).click();
}

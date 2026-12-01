import { useEffect, useRef, useState } from 'react';
import { organization } from '../domain/model';

export const demoAccounts = ['am-factory', 'am-cargo', 'controller', 'ge-store'].map(organization);
export const homeFor = (role: (typeof demoAccounts)[number]['role']) =>
  role === 'consumer' ? 'inventory' : 'overview';

type Provider = {
  isMetaMask?: boolean;
  request: (request: { method: string }) => Promise<unknown>;
  on: (event: string, listener: (value: unknown) => void) => void;
  removeListener: (event: string, listener: (value: unknown) => void) => void;
};
type Connection = { address: string; provider: Provider };
type Session = { address: string; orgId: string };
const sessionKey = 'armtrace-session';
const addressFrom = (accounts: unknown) =>
  Array.isArray(accounts) && /^0x[\da-f]{40}$/i.test(accounts[0])
    ? (accounts[0] as string).toLowerCase()
    : null;

function readSession(): Session | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey) ?? 'null');
    if (typeof value?.address === 'string' && demoAccounts.some((org) => org.id === value.orgId))
      return value;
  } catch {
    // Sign-in still works when session storage is unavailable.
  }
  return null;
}

function saveSession(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // The active session remains in memory.
  }
}

export function useDemoSession() {
  const [savedSession] = useState(readSession);
  const [restoring, setRestoring] = useState(!!savedSession);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const announced = useRef<Provider | null>(null);
  const getProvider = () => {
    const injected = (window as Window & { ethereum?: Provider }).ethereum;
    return announced.current ?? (injected?.isMetaMask ? injected : null);
  };

  useEffect(() => {
    let active = true;
    const discover = (event: Event) => {
      const { info, provider } = (
        event as CustomEvent<{
          info: { rdns: string };
          provider: Provider;
        }>
      ).detail;
      if (info.rdns === 'io.metamask') announced.current = provider;
    };
    window.addEventListener('eip6963:announceProvider', discover);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    if (savedSession) {
      const provider = getProvider();
      void (async () => {
        try {
          const address =
            provider && addressFrom(await provider.request({ method: 'eth_accounts' }));
          if (!active) return;
          if (provider && address === savedSession.address) {
            setConnection({ address, provider });
            setOrgId(savedSession.orgId);
          } else saveSession(null);
        } catch {
          if (active) saveSession(null);
        } finally {
          if (active) setRestoring(false);
        }
      })();
    }
    return () => {
      active = false;
      window.removeEventListener('eip6963:announceProvider', discover);
    };
  }, [savedSession]);

  useEffect(() => {
    if (!connection) return;
    const { address, provider } = connection;
    const endSession = () => {
      saveSession(null);
      setConnection(null);
      setOrgId(null);
      setError('MetaMask-ի հաշիվը փոխվել կամ անջատվել է։ Կրկին միացրեք դրամապանակը։');
    };
    const accountsChanged = (accounts: unknown) => {
      if (addressFrom(accounts) !== address) endSession();
    };
    provider.on('accountsChanged', accountsChanged);
    provider.on('disconnect', endSession);
    return () => {
      provider.removeListener('accountsChanged', accountsChanged);
      provider.removeListener('disconnect', endSession);
    };
  }, [connection]);

  return {
    address: connection?.address ?? null,
    orgId,
    restoring,
    connecting,
    error,
    connect: async () => {
      if (connecting || connection) return;
      const provider = getProvider();
      if (!provider) {
        setError('MetaMask-ը չի գտնվել։ Տեղադրեք կամ միացրեք դիտարկիչի MetaMask ընդլայնումը։');
        return;
      }
      setConnecting(true);
      setError('');
      try {
        const address = addressFrom(await provider.request({ method: 'eth_requestAccounts' }));
        if (!address) throw new Error();
        setConnection({ address, provider });
      } catch (cause) {
        setError(
          (cause as { code?: number } | null)?.code === 4001
            ? 'Դուք չեղարկեցիք միացումը։ Կարող եք կրկին փորձել։'
            : 'Չհաջողվեց միացնել MetaMask-ը։ Ստուգեք դրամապանակը և կրկին փորձեք։',
        );
      } finally {
        setConnecting(false);
      }
    },
    selectAccount: (id: string) => {
      if (!connection || !demoAccounts.some((org) => org.id === id)) return;
      setOrgId(id);
      saveSession({ address: connection.address, orgId: id });
    },
    logout: () => {
      saveSession(null);
      setOrgId(null);
      setConnection(null);
      setError('');
    },
  };
}

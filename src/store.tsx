import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  type Actor,
  type AppState,
  type Command,
  type Role,
  GAS_FEE,
  STORAGE_KEY,
  executeCommand,
  organizations,
  restoreState,
  simulationHash,
} from './domain/model';
import { createSeed } from './domain/seed';
import { Skeleton } from './components/UI';

export type TransactionIntent = { title: string; command: Command; onSuccess?: () => void };
export type TransactionView = TransactionIntent & {
  actor: Actor;
  phase: 'review' | 'pending' | 'success' | 'failed';
  error: string;
  hash: string;
};
type Tone = 'success' | 'error' | 'info';
type ContextValue = {
  state: AppState;
  actor: Actor;
  setIdentity: (role: Role, orgId?: string) => void;
  connect: () => void;
  disconnect: () => void;
  faucet: () => void;
  tx: TransactionView | null;
  request: (intent: TransactionIntent) => boolean;
  confirm: (fail: boolean) => void;
  closeTransaction: () => void;
  notice: string;
  noticeTone: Tone;
  notify: (message: string, tone?: Tone) => void;
  reset: () => Promise<void>;
};
const Context = createContext<ContextValue | null>(null);
export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing app provider');
  return value;
}

// All tabs use the same exclusive lock, then read and write inside it.
// Storage events only update React; they never write an old snapshot back.
function withStateLock<T>(work: () => T | Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request(STORAGE_KEY, work)
    : Promise.resolve().then(work);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [actor, setActor] = useState<Actor>({
    role: location.hash.startsWith('#/passport/') ? 'consumer' : 'manufacturer',
    orgId: 'am-factory',
    connected: false,
  });
  const [tx, setTx] = useState<TransactionView | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<Tone>('info');
  const actorRef = useRef(actor);
  actorRef.current = actor;
  const stateRef = useRef(state);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((message: string, tone: Tone = 'info') => {
    setNotice(message);
    setNoticeTone(tone);
  }, []);
  const adopt = useCallback((next: AppState) => {
    stateRef.current = next;
    setState(next);
  }, []);
  const readLatest = () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved = restoreState(raw);
    if (raw && !saved) throw new Error('Պահպանված տվյալները վնասված են։ Վերաբացեք էջը։');
    const latest = saved ?? stateRef.current;
    if (!latest) throw new Error('Տվյալները հասանելի չեն։');
    return latest;
  };
  const save = (next: AppState) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    adopt(next);
  };

  useEffect(() => {
    let alive = true;
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      // Read current storage rather than a possibly superseded queued event.
      const next = restoreState(localStorage.getItem(STORAGE_KEY));
      if (next) adopt(next);
    };
    window.addEventListener('storage', sync);
    void createSeed().then((seed) =>
      withStateLock(() => {
        if (!alive) return;
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          const restored = restoreState(raw);
          if (!restored) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
            if (raw) notify('Պահպանված տվյալները վերականգնվել են սկզբնական օրինակներով։', 'error');
          }
          adopt(restored ?? seed);
        } catch {
          adopt(seed);
          notify('Տվյալների պահպանումը հասանելի չէ այս դիտարկիչում։', 'error');
        }
      }),
    );
    return () => {
      alive = false;
      window.removeEventListener('storage', sync);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [adopt, notify]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 5500);
    return () => clearTimeout(timeout);
  }, [notice]);

  const setIdentity = useCallback(
    (role: Role, orgId?: string) => {
      if (busy.current) return;
      if (actorRef.current.connected) notify('Դերը փոխվեց․ կրկին միացրեք դրամապանակը։');
      setActor({
        role,
        orgId: orgId ?? organizations.find((org) => org.role === role)?.id ?? 'am-factory',
        connected: false,
      });
      setTx(null);
    },
    [notify],
  );
  const request = (intent: TransactionIntent) => {
    if (busy.current) {
      notify('Սպասեք ընթացիկ գործարքի ավարտին, ապա կրկին փորձեք։');
      return false;
    }
    if (
      actorRef.current.orgId !== actor.orgId ||
      actorRef.current.role !== actor.role ||
      actorRef.current.connected !== actor.connected
    ) {
      notify('Դերը կամ դրամապանակը փոխվել է։ Կրկին կատարեք գործողությունը։', 'error');
      return false;
    }
    if (!actor.connected) {
      notify('Գործողությունը կատարելու համար միացրեք դրամապանակը։');
      return false;
    }
    let latest: AppState;
    try {
      latest = readLatest();
    } catch (error) {
      notify((error as Error).message, 'error');
      return false;
    }
    adopt(latest);
    if (!latest.access[actor.orgId]) {
      notify('Այս կազմակերպության մուտքն անջատված է։', 'error');
      return false;
    }
    setTx({ ...intent, actor: { ...actor }, phase: 'review', error: '', hash: '' });
    return true;
  };
  const confirm = (fail: boolean) => {
    if (!tx || tx.phase !== 'review' || busy.current) return;
    busy.current = true;
    const snapshot = tx;
    setTx({ ...snapshot, phase: 'pending' });
    timer.current = setTimeout(() => {
      const hash = simulationHash();
      void withStateLock(() => {
        const current = readLatest();
        let updated: AppState;
        try {
          if (fail) throw new Error('Սիմուլյացված ցանցային սխալ · Reverted։ Տվյալները չեն փոխվել։');
          updated = executeCommand(current, snapshot.actor, snapshot.command, {
            date: new Date().toISOString(),
            hash,
          });
        } catch (error) {
          // Failed commands append a receipt, without replacing newer business data.
          save({
            ...current,
            transactions: [
              {
                id: hash,
                batchId: 'batchId' in snapshot.command ? snapshot.command.batchId : '—',
                title: snapshot.title,
                orgId: snapshot.actor.orgId,
                date: new Date().toISOString(),
                hash,
                status: 'failed',
              },
              ...current.transactions,
            ],
          });
          setTx({
            ...snapshot,
            phase: 'failed',
            error: error instanceof Error ? error.message : 'Գործարքը չի կատարվել։',
            hash,
          });
          return;
        }
        save(updated);
        setTx({ ...snapshot, phase: 'success', hash });
        try {
          snapshot.onSuccess?.();
        } catch {
          notify('Փոփոխությունը պահպանված է։ Վերաբացեք բաժինը։');
        }
      })
        .catch((error: unknown) => {
          setTx({
            ...snapshot,
            phase: 'failed',
            error: error instanceof Error ? error.message : 'Չհաջողվեց պահպանել փոփոխությունը։',
            hash,
          });
        })
        .finally(() => {
          busy.current = false;
        });
    }, 1100);
  };
  const reset = async () => {
    if (busy.current) return;
    const seed = await createSeed();
    await withStateLock(() => save(seed));
    setActor({ role: 'manufacturer', orgId: 'am-factory', connected: false });
    setTx(null);
    notify('Չորս սցենարները վերականգնված են։', 'success');
  };
  if (!state)
    return (
      <div className="boot">
        <strong>ArmTrace</strong>
        <Skeleton />
      </div>
    );
  return (
    <Context.Provider
      value={{
        state,
        actor,
        setIdentity,
        connect: () => {
          if (actor.role === 'consumer') {
            notify('Ապրանքի պատմությունը հասանելի է առանց դրամապանակի։');
            return;
          }
          if (!state.access[actor.orgId]) {
            notify('Այս կազմակերպության մուտքն անջատված է։', 'error');
            return;
          }
          setActor({ ...actor, connected: true });
        },
        disconnect: () => {
          if (!busy.current) setActor({ ...actor, connected: false });
        },
        faucet: () => {
          if (!actor.connected || busy.current) return;
          const orgId = actor.orgId;
          void withStateLock(() => {
            const current = readLatest();
            if (!current.access[orgId]) throw new Error('Այս կազմակերպության մուտքն անջատված է։');
            save({
              ...current,
              balances: {
                ...current.balances,
                [orgId]: Math.round(((current.balances[orgId] ?? 0) + 1) * 1000) / 1000,
              },
            });
            notify('+1 MOCK-ETH ավելացվել է Ձեր փորձնական հաշվին։', 'success');
          }).catch((error: Error) => notify(error.message, 'error'));
        },
        tx,
        request,
        confirm,
        closeTransaction: () => {
          if (!busy.current) setTx(null);
        },
        notice,
        noticeTone,
        notify,
        reset,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export { GAS_FEE };

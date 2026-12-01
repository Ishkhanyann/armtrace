import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  type Actor,
  type AppState,
  type Command,
  GAS_FEE,
  STORAGE_KEY,
  executeCommand,
  organization,
  restoreState,
  simulationHash,
} from './domain/model';
import { createSeed } from './domain/seed';
import { Skeleton } from './components/UI';
import { useDemoSession } from './lib/session';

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
  actor: Actor | null;
  session: ReturnType<typeof useDemoSession>;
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

export function useWorkspace() {
  const app = useApp();
  if (!app.actor) throw new Error('Missing workspace account');
  return { ...app, actor: app.actor };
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
  const session = useDemoSession();
  const actor = useMemo<Actor | null>(() => {
    if (!session.orgId || !session.address) return null;
    return { role: organization(session.orgId).role, orgId: session.orgId, connected: true };
  }, [session.orgId, session.address]);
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

  const activeTx = tx?.actor === actor ? tx : null;
  const request = (intent: TransactionIntent) => {
    if (busy.current) {
      notify('Սպասեք ընթացիկ գործարքի ավարտին, ապա կրկին փորձեք։');
      return false;
    }
    if (!actor || actorRef.current !== actor) {
      notify('Դերը կամ դրամապանակը փոխվել է։ Կրկին կատարեք գործողությունը։', 'error');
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
    setTx({ ...intent, actor, phase: 'review', error: '', hash: '' });
    return true;
  };
  const confirm = (fail: boolean) => {
    if (!activeTx || activeTx.phase !== 'review' || busy.current) return;
    busy.current = true;
    const snapshot = activeTx;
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
          if (actorRef.current === snapshot.actor)
            setTx({
              ...snapshot,
              phase: 'failed',
              error: error instanceof Error ? error.message : 'Գործարքը չի կատարվել։',
              hash,
            });
          return;
        }
        save(updated);
        if (actorRef.current !== snapshot.actor) return;
        setTx({ ...snapshot, phase: 'success', hash });
        try {
          snapshot.onSuccess?.();
        } catch {
          notify('Փոփոխությունը պահպանված է։ Վերաբացեք բաժինը։');
        }
      })
        .catch((error: unknown) => {
          if (actorRef.current !== snapshot.actor) return;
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
    if (actor?.role !== 'admin' || busy.current) return;
    const seed = await createSeed();
    if (actorRef.current !== actor) return;
    await withStateLock(() => save(seed));
    setTx(null);
    notify('Չորս սցենարները վերականգնված են։', 'success');
  };
  if (!state || session.restoring)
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
        session,
        faucet: () => {
          if (!actor || busy.current) return;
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
        tx: activeTx,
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

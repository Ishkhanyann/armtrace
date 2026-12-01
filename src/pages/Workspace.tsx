import { useEffect, useRef, useState } from 'react';
import {
  Activity as ActivityIcon,
  Bell,
  Box,
  CircleHelp,
  FileCheck2,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  RotateCcw,
  ScanLine,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store';
import { batchesFor, organization, type Role } from '../domain/model';
import { activityEntries, dateTime, roleLabels } from '../lib/format';
import { homeFor } from '../lib/session';
import { attentionItems } from '../lib/attention';
import { ActionBar, Button, ConfirmDialog, Empty, Modal, PageHeading } from '../components/UI';
import { QRModal, ScannerModal } from '../components/QRTools';
import { TransactionModal, WalletControl } from '../components/Wallet';
import { BatchTable } from '../components/BatchTable';
import BatchDetails from '../components/BatchDetails';
import Overview from './Overview';
import { Documents, Participants, RegisterModal, RoutePage, Transfers } from './Operations';
import Activity from './Activity';
import { Inventory, InventoryProduct } from './Inventory';
import { Brand } from './SignIn';

const staff: Role[] = ['manufacturer', 'logistics', 'admin'];
const navigation = [
  { id: 'overview', label: 'Ընդհանուր պատկեր', icon: LayoutDashboard, roles: staff },
  { id: 'batches', label: 'Խմբաքանակներ', icon: Box, roles: staff },
  { id: 'routes', label: 'Երթուղիներ', icon: Globe2, roles: staff, batch: true },
  { id: 'transfers', label: 'Փոխանցումներ', icon: Truck, roles: staff, batch: true },
  { id: 'documents', label: 'Փաստաթղթեր', icon: FileCheck2, roles: staff, batch: true },
  { id: 'activity', label: 'Իրադարձություններ', icon: ActivityIcon, roles: staff },
  { id: 'participants', label: 'Մասնակիցներ', icon: Users, roles: ['admin'] },
  { id: 'inventory', label: 'Իմ ապրանքները', icon: Package, roles: ['consumer'], batch: true },
] as const;

function navigationFor(role: Role) {
  return navigation.filter((item) => (item.roles as readonly Role[]).includes(role));
}

export function workspacePage(hash: string, role: Role) {
  const match = /^#\/([a-z]+)(?:\/(AT-\d{4}-\d{3,}))?$/.exec(hash);
  if (!match) return null;
  const [, pageId, batchId] = match;
  const page = navigationFor(role).find((item) => item.id === pageId);
  if (!page || (batchId && !('batch' in page))) return null;
  return { page, batchId };
}

const notificationStorageKey = 'armtrace-read-notifications';
function readNotificationKeys(): Record<string, string[]> {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(notificationStorageKey) ?? '{}');
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(
      Object.entries(saved).filter(
        ([, value]) => Array.isArray(value) && value.every((key) => typeof key === 'string'),
      ),
    );
  } catch {
    return {};
  }
}

export default function Workspace({ hash, onLogout }: { hash: string; onLogout: () => void }) {
  const { actor, state, notify, reset, tx } = useWorkspace();
  const nav = navigationFor(actor.role);
  const route = workspacePage(hash, actor.role);
  const current = route?.page ?? nav[0];
  const batches = batchesFor(state.batches, actor);
  const selected = route?.batchId ? batches.find((item) => item.id === route.batchId) : batches[0];
  const shop = actor.role === 'consumer';
  const admin = actor.role === 'admin';
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [qrId, setQrId] = useState<string | null>(null);
  const [scanner, setScanner] = useState(false);
  const [register, setRegister] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [help, setHelp] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [readFeed, setReadFeed] = useState(readNotificationKeys);
  const [mobile, setMobile] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(notificationStorageKey, JSON.stringify(readFeed));
    } catch {
      // Read markers are optional session data.
    }
  }, [readFeed]);
  useEffect(() => {
    setMobile(false);
    setDetailsId(null);
    setNotifications(false);
  }, [hash]);
  useEffect(() => {
    if (!mobile) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    navRef.current?.querySelector<HTMLElement>('a')?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobile(false);
      if (event.key !== 'Tab') return;
      const nodes = navRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      );
      if (!nodes?.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', key);
      menuRef.current?.focus();
    };
  }, [mobile]);
  useEffect(() => {
    if (!notifications) return;
    const close = (event: PointerEvent) => {
      if (
        !notificationRef.current?.contains(event.target as Node) &&
        !bellRef.current?.contains(event.target as Node)
      )
        setNotifications(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifications(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [notifications]);

  const tasks = attentionItems(state, actor);
  const batchIds = new Set(batches.map((batch) => batch.id));
  const latest = activityEntries(state)
    .filter((event) => admin || batchIds.has(event.batchId))
    .slice(0, 4);
  const unread = tasks.some((task) => !readFeed[actor.orgId]?.includes(task.key));
  const detailed = batches.find((item) => item.id === detailsId);
  const org = organization(actor.orgId);
  const openAction = (id: string, page: 'transfers' | 'documents') => {
    location.hash = `/${page}/${id}`;
  };
  const selectBatch = (id: string) => {
    location.hash = `/${current.id}/${id}`;
  };
  const onFound = (id: string) => {
    if (!batchIds.has(id)) {
      notify('Այս խմբաքանակը հասանելի չէ Ձեր հաշվին։', 'error');
      return;
    }
    setScanner(false);
    setDetailsId(null);
    openAction(id, 'transfers');
  };
  const showScan =
    current.id === 'batches' || current.id === 'routes' || current.id === 'transfers';
  const batchPage = 'batch' in current && !shop;
  const inventoryDetail = current.id === 'inventory' && route?.batchId && selected;

  return (
    <div className="app">
      <div
        className={`sidebar-shade ${mobile ? 'visible' : ''}`}
        onClick={() => setMobile(false)}
      />
      <aside ref={navRef} className={`sidebar ${mobile ? 'open' : ''}`} aria-label="Նավարկում">
        <Brand href={`#/${homeFor(actor.role)}`} />
        <button
          className="mobile-close icon-button"
          aria-label="Փակել ընտրացանկը"
          onClick={() => setMobile(false)}
        >
          <X size={20} />
        </button>
        <nav aria-label="Գլխավոր ընտրացանկ">
          {nav.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#/${id}`}
              aria-current={current.id === id ? 'page' : undefined}
              className={current.id === id ? 'active' : ''}
              onClick={() => setMobile(false)}
            >
              <Icon size={19} strokeWidth={1.7} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {!shop && (
            <button
              onClick={() => {
                setMobile(false);
                setHelp(true);
              }}
            >
              <CircleHelp size={18} /> Ցուցադրության ուղեցույց
            </button>
          )}
          {admin && (
            <button
              onClick={() => {
                setMobile(false);
                setResetting(true);
              }}
            >
              <RotateCcw size={16} /> Վերականգնել սցենարները
            </button>
          )}
          <div className="sidebar-profile">
            <span className="avatar">{org.initials}</span>
            <div>
              <strong>{org.name}</strong>
              <small>{roleLabels[actor.role]}</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            ref={menuRef}
            className="icon-button mobile-menu"
            aria-label="Բացել ընտրացանկը"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
          >
            <Menu size={22} />
          </button>
          <div className="topbar-actions">
            {!shop && (
              <div className="notification-wrap">
                <button
                  ref={bellRef}
                  className="icon-button notification-button"
                  aria-label="Ծանուցումներ"
                  aria-expanded={notifications}
                  onClick={() => {
                    setNotifications(!notifications);
                    setReadFeed((value) => ({
                      ...value,
                      [actor.orgId]: tasks.map((task) => task.key),
                    }));
                  }}
                >
                  <Bell size={19} />
                  {unread && <i />}
                </button>
                {notifications && (
                  <div ref={notificationRef} className="notification-panel">
                    <strong>Ձեր անելիքները</strong>
                    {tasks.length ? (
                      tasks.map((task) => (
                        <button
                          key={task.key}
                          onClick={() => {
                            openAction(task.batchId, task.page);
                            setNotifications(false);
                          }}
                        >
                          <span>{task.title}</span>
                          <small>{task.detail}</small>
                        </button>
                      ))
                    ) : (
                      <p className="operation-hint">Այս պահին անելիքներ չկան։</p>
                    )}
                    {latest.length > 0 && (
                      <details className="notification-history">
                        <summary>Վերջին իրադարձությունները</summary>
                        {latest.map((event) => (
                          <button
                            key={event.id}
                            onClick={() => {
                              if (event.batchId !== '—') setDetailsId(event.batchId);
                              else location.hash = '/participants';
                              setNotifications(false);
                            }}
                          >
                            <span>{event.title}</span>
                            <small>
                              {event.batchId !== '—' ? `${event.batchId} · ` : ''}
                              {dateTime(event.date)}
                            </small>
                          </button>
                        ))}
                      </details>
                    )}
                  </div>
                )}
              </div>
            )}
            <WalletControl />
            <Button className="logout-button" onClick={onLogout}>
              <LogOut size={16} /> Դուրս գալ
            </Button>
          </div>
        </header>
        <main className="dashboard-main">
          {!inventoryDetail && (
            <PageHeading title={current.label}>
              {showScan && (
                <Button onClick={() => setScanner(true)}>
                  <ScanLine size={17} /> Սկանավորել QR
                </Button>
              )}
            </PageHeading>
          )}
          {current.id === 'overview' && <Overview onDetails={setDetailsId} onAction={openAction} />}
          {current.id === 'batches' && (
            <>
              {actor.role === 'manufacturer' && (
                <ActionBar>
                  <Button variant="primary" onClick={() => setRegister(true)}>
                    <Plus size={18} /> Նոր խմբաքանակ
                  </Button>
                </ActionBar>
              )}
              <BatchTable batches={batches} onDetails={setDetailsId} onQR={setQrId} />
            </>
          )}
          {selected && current.id === 'routes' && (
            <RoutePage batch={selected} onSelect={selectBatch} />
          )}
          {selected && current.id === 'transfers' && (
            <Transfers batch={selected} onSelect={selectBatch} />
          )}
          {selected && current.id === 'documents' && (
            <Documents key={selected.id} batch={selected} onSelect={selectBatch} />
          )}
          {current.id === 'activity' && <Activity />}
          {current.id === 'participants' && <Participants />}
          {current.id === 'inventory' && !route?.batchId && <Inventory batches={batches} />}
          {inventoryDetail && <InventoryProduct batch={selected} orgId={actor.orgId} />}
          {!selected && (batchPage || route?.batchId) && (
            <Empty title="Խմբաքանակը չի գտնվել կամ հասանելի չէ։">
              <a className="text-button" href={`#/${shop ? 'inventory' : 'batches'}`}>
                Վերադառնալ ցանկին
              </a>
            </Empty>
          )}
        </main>
      </div>
      {detailed && !tx && (
        <BatchDetails
          batch={detailed}
          onClose={() => setDetailsId(null)}
          onQR={() => {
            setDetailsId(null);
            setQrId(detailed.id);
          }}
        />
      )}
      {qrId && batchIds.has(qrId) && !tx && (
        <QRModal batchId={qrId} onClose={() => setQrId(null)} />
      )}
      {scanner && <ScannerModal onClose={() => setScanner(false)} onFound={onFound} />}
      {register && (
        <RegisterModal
          onClose={() => setRegister(false)}
          onCreated={(id) => {
            setRegister(false);
            location.hash = '/batches';
            setQrId(id);
          }}
        />
      )}
      {resetting && (
        <ConfirmDialog
          title="Վերականգնել ցուցադրությունը"
          confirmLabel="Վերականգնել"
          onClose={() => setResetting(false)}
          onConfirm={() => {
            void reset()
              .then(() => {
                location.hash = '/overview';
                setResetting(false);
              })
              .catch(() => notify('Չհաջողվեց վերականգնել սցենարները։', 'error'));
          }}
        >
          <p>
            Ձեր ավելացրած խմբաքանակներն ու փոփոխությունները կջնջվեն այս դիտարկիչից և մյուս բաց
            ներդիրներից։
          </p>
        </ConfirmDialog>
      )}
      {help && (
        <Modal title="Ցուցադրության ուղեցույց" onClose={() => setHelp(false)}>
          <div className="help-list">
            <p>
              <strong>Փոխանցում</strong>Ուղարկողը ստորագրում է։ Ստացողը մուտք է գործում իր հաշվով և
              հաստատում ընդունումը։
            </p>
            <p>
              <strong>Փաստաթղթեր</strong>Վերահսկողը ստուգում է փաստաթղթերը և գրանցում խնդրի
              լուծումը։
            </p>
            <p>
              <strong>Ապրանքի անձնագիր</strong>Բացեք QR կոդը կամ անձնագիրը խմբաքանակի քարտից։
            </p>
          </div>
          <Button variant="primary" className="full" onClick={() => setHelp(false)}>
            Պատրաստ է
          </Button>
        </Modal>
      )}
      <TransactionModal />
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Activity as ActivityIcon,
  ArrowRight,
  Bell,
  Box,
  CircleHelp,
  FileCheck2,
  Globe2,
  LayoutDashboard,
  Eye,
  Menu,
  Package,
  Plus,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from './store';
import { type Role, organization, organizations } from './domain/model';
import { activityEntries, dateTime, roleLabels } from './lib/format';
import { attentionItems } from './lib/attention';
import { ActionBar, Button, ConfirmDialog, Modal, PageHeading, Toast } from './components/UI';
import { QRModal, ScannerModal } from './components/QRTools';
import { TransactionModal, WalletControl } from './components/Wallet';
import { BatchTable } from './components/BatchTable';
import BatchDetails from './components/BatchDetails';
import Overview from './pages/Overview';
import { Documents, Participants, RegisterModal, RoutePage, Transfers } from './pages/Operations';
import Passport from './pages/Passport';
import Activity from './pages/Activity';

const navigation = [
  { id: 'overview', label: 'Ընդհանուր պատկեր', icon: LayoutDashboard },
  { id: 'batches', label: 'Խմբաքանակներ', icon: Box },
  { id: 'routes', label: 'Երթուղիներ', icon: Globe2 },
  { id: 'transfers', label: 'Փոխանցումներ', icon: Truck },
  { id: 'documents', label: 'Փաստաթղթեր', icon: FileCheck2 },
  { id: 'activity', label: 'Իրադարձություններ', icon: ActivityIcon },
  { id: 'participants', label: 'Մասնակիցներ', icon: Users },
];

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

export default function App() {
  const { state, actor, setIdentity, notice, noticeTone, notify, reset, tx } = useApp();
  const [hash, setHash] = useState(location.hash);
  const [selectedId, setSelectedId] = useState(state.batches[0].id);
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
      /* Read markers are optional session data. */
    }
  }, [readFeed]);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      setMobile(false);
      setDetailsId(null);
      setNotifications(false);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    if (hash.startsWith('#/passport/') && actor.role !== 'consumer') setIdentity('consumer');
    else if (!hash.startsWith('#/passport/') && actor.role === 'consumer')
      setIdentity('manufacturer');
  }, [hash, actor.role, setIdentity, tx?.phase]);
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
      const first = nodes[0],
        last = nodes[nodes.length - 1];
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
  const page = hash.replace('#/', '').split('/')[0] || 'overview';
  const current = navigation.find((item) => item.id === page) ?? navigation[0];
  const batch = state.batches.find((item) => item.id === selectedId) ?? state.batches[0];
  const detailed = state.batches.find((item) => item.id === detailsId);
  const isPublic = actor.role === 'consumer' || page === 'passport';
  let passportId = selectedId;
  try {
    if (page === 'passport') passportId = decodeURIComponent(hash.split('/')[2] ?? '');
  } catch {
    passportId = '';
  }
  const roleChange = (role: Role) => {
    const target = role === 'consumer' ? `/passport/${batch.id}` : '/overview';
    setHash(`#${target}`);
    setIdentity(role);
    location.hash = target;
    setRegister(false);
    setNotifications(false);
  };
  const openDetails = (id: string) => {
    setSelectedId(id);
    setDetailsId(id);
  };
  const onAction = (id: string, target: 'documents' | 'transfers') => {
    setSelectedId(id);
    location.hash = `/${target}`;
  };
  const onFound = (id: string) => {
    if (!state.batches.some((item) => item.id === id)) {
      notify('Այս համարով խմբաքանակ չի գտնվել։', 'error');
      return;
    }
    setScanner(false);
    setSelectedId(id);
    location.hash = isPublic ? `/passport/${id}` : '/transfers';
    setDetailsId(null);
  };
  const tasks = attentionItems(state, actor);
  const relatedBatches = new Set(
    state.batches
      .filter(
        (item) =>
          item.manufacturerId === actor.orgId ||
          item.custodianId === actor.orgId ||
          item.transfer?.to === actor.orgId,
      )
      .map((item) => item.id),
  );
  const latest = activityEntries(state)
    .filter((event) => actor.role === 'admin' || relatedBatches.has(event.batchId))
    .slice(0, 4);
  const unread = tasks.some((task) => !readFeed[actor.orgId]?.includes(task.key));
  return (
    <div className={isPublic ? 'app consumer-app' : 'app'}>
      {!isPublic && (
        <>
          <div
            className={`sidebar-shade ${mobile ? 'visible' : ''}`}
            onClick={() => setMobile(false)}
          />
          <aside ref={navRef} className={`sidebar ${mobile ? 'open' : ''}`} aria-label="Նավարկում">
            <a href="#/overview" className="brand">
              <span>
                <Package size={26} strokeWidth={1.8} />
              </span>
              <div>
                arm<span>trace</span>
              </div>
            </a>
            <button
              className="mobile-close icon-button"
              aria-label="Փակել ընտրացանկը"
              onClick={() => setMobile(false)}
            >
              <X size={20} />
            </button>
            <nav aria-label="Գլխավոր ընտրացանկ">
              {navigation
                .filter((item) => item.id !== 'participants' || actor.role === 'admin')
                .map(({ id, label, icon: Icon }) => (
                  <a
                    key={id}
                    href={`#/${id}`}
                    aria-current={current.id === id ? 'page' : undefined}
                    className={current.id === id ? 'active' : ''}
                  >
                    <Icon size={19} strokeWidth={1.7} />
                    <span>{label}</span>
                  </a>
                ))}
            </nav>
            <div className="sidebar-bottom">
              <button
                onClick={() => {
                  setMobile(false);
                  setHelp(true);
                }}
              >
                <CircleHelp size={18} />
                Ցուցադրության ուղեցույց
              </button>
              <button
                onClick={() => {
                  setMobile(false);
                  setResetting(true);
                }}
              >
                <RotateCcw size={16} />
                Վերականգնել սցենարները
              </button>
              <div className="sidebar-profile">
                <span className="avatar">{organization(actor.orgId).initials}</span>
                <div>
                  <strong>{organization(actor.orgId).name}</strong>
                  <small>{roleLabels[actor.role]}</small>
                </div>
                <button
                  className="icon-button"
                  title="Դիտել որպես սպառող"
                  aria-label="Դիտել որպես սպառող"
                  onClick={() => roleChange('consumer')}
                >
                  <Eye size={17} />
                </button>
              </div>
            </div>
          </aside>
        </>
      )}
      <div className="main-shell">
        <header className="topbar">
          {isPublic ? (
            <a href="#/passport/AT-2026-001" className="brand consumer-logo">
              <span>
                <Package size={24} />
              </span>
              <div>
                arm<span>trace</span>
              </div>
            </a>
          ) : (
            <>
              <button
                ref={menuRef}
                className="icon-button mobile-menu"
                aria-label="Բացել ընտրացանկը"
                aria-expanded={mobile}
                onClick={() => setMobile(true)}
              >
                <Menu size={22} />
              </button>
            </>
          )}
          <div className="topbar-actions">
            {isPublic ? (
              <button
                className="text-button staff-entry"
                onClick={() => roleChange('manufacturer')}
              >
                Աշխատանքային միջավայր
              </button>
            ) : (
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
                            onAction(task.batchId, task.page);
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
                              if (event.batchId !== '—') openDetails(event.batchId);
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
            <WalletControl publicView={isPublic} />
          </div>
        </header>
        {isPublic ? (
          <>
            <Passport
              batch={state.batches.find((item) => item.id === passportId)}
              missingId={passportId}
              onLookup={(id) => {
                location.hash = `/passport/${id}`;
              }}
              onScan={() => setScanner(true)}
            />
          </>
        ) : (
          <>
            <div className="identity-bar">
              <div className="identity-label">
                <ShieldCheck size={15} />
                <span>Ցուցադրական դեր</span>
              </div>
              <select
                aria-label="Ցուցադրական դեր"
                value={actor.role}
                onChange={(event) => roleChange(event.target.value as Role)}
                disabled={tx?.phase === 'pending'}
              >
                {Object.entries(roleLabels).map(([role, label]) => (
                  <option key={role} value={role}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Կազմակերպություն"
                value={actor.orgId}
                disabled={tx?.phase === 'pending'}
                onChange={(event) => {
                  setIdentity(actor.role, event.target.value);
                  setRegister(false);
                }}
              >
                {organizations
                  .filter((org) => org.role === actor.role)
                  .map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
              </select>
              {!state.access[actor.orgId] && (
                <span className="identity-note">Այս կազմակերպության մուտքն անջատված է</span>
              )}
            </div>
            <main className="dashboard-main">
              <PageHeading title={current.label}>
                {['batches', 'transfers', 'routes'].includes(current.id) &&
                  !(current.id === 'batches' && actor.role === 'logistics') && (
                    <Button onClick={() => setScanner(true)}>
                      <ScanLine size={17} />
                      Սկանավորել QR
                    </Button>
                  )}
              </PageHeading>
              {current.id === 'overview' && (
                <Overview onDetails={openDetails} onAction={onAction} />
              )}
              {current.id === 'batches' && (
                <>
                  {actor.role === 'manufacturer' && (
                    <ActionBar>
                      <Button
                        variant="primary"
                        disabled={!state.access[actor.orgId]}
                        onClick={() => setRegister(true)}
                      >
                        <Plus size={18} />
                        Նոր խմբաքանակ
                      </Button>
                    </ActionBar>
                  )}
                  {actor.role === 'logistics' && (
                    <ActionBar>
                      <Button variant="primary" onClick={() => setScanner(true)}>
                        <ScanLine size={18} />
                        Սկանավորել QR
                      </Button>
                    </ActionBar>
                  )}
                  <BatchTable batches={state.batches} onDetails={openDetails} onQR={setQrId} />
                </>
              )}
              {current.id === 'routes' && <RoutePage batch={batch} onSelect={setSelectedId} />}
              {current.id === 'transfers' && <Transfers batch={batch} onSelect={setSelectedId} />}
              {current.id === 'documents' && (
                <Documents key={batch.id} batch={batch} onSelect={setSelectedId} />
              )}
              {current.id === 'activity' && <Activity />}
              {current.id === 'participants' &&
                (actor.role === 'admin' ? (
                  <Participants />
                ) : (
                  <div className="card padded">
                    <p>Այս բաժինը հասանելի է վերահսկողին։</p>
                  </div>
                ))}
            </main>
          </>
        )}
      </div>
      {detailed && !isPublic && !tx && (
        <BatchDetails
          batch={detailed}
          onClose={() => setDetailsId(null)}
          onQR={() => {
            setDetailsId(null);
            setQrId(detailed.id);
          }}
        />
      )}
      {qrId && !tx && <QRModal batchId={qrId} onClose={() => setQrId(null)} />}
      {scanner && <ScannerModal onClose={() => setScanner(false)} onFound={onFound} />}
      {register && (
        <RegisterModal
          key={actor.orgId}
          onClose={() => setRegister(false)}
          onCreated={(id) => {
            setRegister(false);
            setSelectedId(id);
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
                setSelectedId('AT-2026-001');
                location.hash = '/overview';
                setResetting(false);
              })
              .catch(() => notify('Չհաջողվեց վերականգնել սցենարները։', 'error'));
          }}
        >
          <p>
            Ձեր ավելացրած խմբաքանակներն ու փոփոխությունները կջնջվեն այս դիտարկիչից և մյուս բաց
            ներդիրներից։ Կվերականգնվեն չորս սկզբնական սցենարները։
          </p>
        </ConfirmDialog>
      )}
      {help && (
        <Modal title="Ցուցադրության ուղեցույց" onClose={() => setHelp(false)}>
          <div className="help-list">
            <p>
              <strong>1. Միացրեք դրամապանակը</strong>Ընտրեք դեր և կազմակերպություն, ապա սեղմեք
              Connect Wallet։
            </p>
            <p>
              <strong>2. Փորձեք փոխանցումը</strong>Ուղարկողը ստորագրում է։ Ստացողը ստուգում և
              հաստատում է ընդունումը։ Միայն երկրորդ ստորագրությունից հետո է փոխվում պատասխանատուն։
            </p>
            <p>
              <strong>3. Լուծեք խնդիրները</strong>Վերահսկողը ստուգում է փաստաթղթերն ու գրանցում
              լուծումը։
            </p>
            <p>
              <strong>4. Դիտեք գնորդի աչքերով</strong>Բացեք QR կոդը կամ ապրանքի անձնագիրը։
            </p>
          </div>
          <p className="info-box">
            Բոլոր կազմակերպությունները, գործարքներն ու տեղադրությունները ցուցադրական են։
          </p>
          <Button variant="primary" className="full" onClick={() => setHelp(false)}>
            Պատրաստ է <ArrowRight size={16} />
          </Button>
        </Modal>
      )}
      {!isPublic && <TransactionModal />}
      {notice && <Toast message={notice} tone={noticeTone} onClose={() => notify('')} />}
    </div>
  );
}

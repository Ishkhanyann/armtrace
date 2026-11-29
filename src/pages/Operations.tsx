import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  FileWarning,
  PackageCheck,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import {
  type Batch,
  type RegisterInput,
  accessBlockReason,
  canTransfer,
  canResolve,
  documentMatches,
  nextStop,
  nextBatchId,
  organization,
  organizations,
  referenceDocument,
  routeFor,
  routes,
  sha256,
} from '../domain/model';
import { dateTime, downloadBlob, roleLabels } from '../lib/format';
import {
  ActionBar,
  BatchBadge,
  Button,
  Card,
  ConfirmDialog,
  Empty,
  Field,
  Modal,
} from '../components/UI';
import RouteMap from '../components/RouteMap';

export function BatchPicker({ batch, onSelect }: { batch: Batch; onSelect: (id: string) => void }) {
  const { state } = useApp();
  return (
    <label className="batch-picker">
      Խմբաքանակ
      <select value={batch.id} onChange={(event) => onSelect(event.target.value)}>
        {state.batches.map((item) => (
          <option key={item.id} value={item.id}>
            {item.id} · {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TransferPanel({ batch }: { batch: Batch }) {
  const { state, actor, request, setIdentity, connect } = useApp();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    setRejecting(false);
    setNote('');
  }, [batch.id, actor.orgId, actor.role]);
  const receiverId = batch.transfer?.to ?? nextStop(batch)?.organizationId;
  const sender = organization(batch.custodianId);
  const receiver = receiverId ? organization(receiverId) : null;
  const active = state.access[actor.orgId];
  const allowed = active && actor.connected;
  const switchTo = (id: string) => {
    const org = organization(id);
    setIdentity(org.role, id);
  };
  const delivered = batch.status === 'delivered';
  return (
    <div className="transfer-panel">
      <span className="badge">Multisig 2/2</span>
      {!delivered && (
        <div className="transfer-parties">
          <div>
            <span className="avatar">{sender.initials}</span>
            <small>Ուղարկող</small>
            <strong>{sender.name}</strong>
            <span className={`signature-state ${batch.transfer ? 'signed' : ''}`}>
              {batch.transfer ? (
                <>
                  <Check size={13} />
                  Ստորագրված է
                </>
              ) : (
                'Սպասում է ստորագրության'
              )}
            </span>
          </div>
          <ArrowRight size={20} />
          <div>
            <span className="avatar green">{receiver?.initials ?? '✓'}</span>
            <small>Ստացող</small>
            <strong>{receiver?.name ?? 'Երթուղին ավարտված է'}</strong>
            <span className="signature-state">Սպասում է հաստատման</span>
          </div>
        </div>
      )}
      {batch.note && (
        <div className="issue-box">
          <FileWarning size={18} />
          <div>
            <p>{batch.note}</p>
            <a href="#/documents" className="text-button">
              Դիտել փաստաթղթերն ու խնդիրը <ArrowRight size={14} />
            </a>
          </div>
        </div>
      )}
      {delivered && (
        <div className="success-box">
          <CheckCircle2 size={20} />
          Խմբաքանակն առաքված է։
        </div>
      )}
      {canTransfer(batch) &&
        (actor.orgId === batch.custodianId ? (
          <>
            <ActionBar>
              <Button
                variant="primary"
                disabled={!allowed || !receiverId || !state.access[receiverId]}
                onClick={() =>
                  request({
                    title: 'Ստորագրել փոխանցումը',
                    command: { type: 'transfer', batchId: batch.id },
                  })
                }
              >
                Ստորագրել և փոխանցել <ArrowRight size={16} />
              </Button>
            </ActionBar>
            {receiverId && !state.access[receiverId] && (
              <p className="operation-hint">Ստացողի մուտքն անջատված է։</p>
            )}
          </>
        ) : (
          <Button onClick={() => switchTo(batch.custodianId)}>Անցնել ուղարկողի միջավայրին</Button>
        ))}
      {batch.transfer &&
        !batch.note &&
        (actor.orgId === batch.transfer.to ? (
          <ActionBar>
            <Button variant="danger-outline" disabled={!allowed} onClick={() => setRejecting(true)}>
              <X size={16} />
              Մերժել ընդունումը
            </Button>
            <Button
              variant="primary"
              disabled={!allowed}
              onClick={() =>
                request({
                  title: 'Confirm Custody',
                  command: { type: 'accept', batchId: batch.id },
                })
              }
            >
              <PackageCheck size={17} />
              Confirm Custody
            </Button>
          </ActionBar>
        ) : (
          <Button onClick={() => switchTo(batch.transfer!.to)}>
            Անցնել ստացողին և հաստատել <ArrowRight size={14} />
          </Button>
        ))}
      {!delivered &&
        active &&
        !actor.connected &&
        (actor.orgId === batch.custodianId || actor.orgId === batch.transfer?.to) && (
          <p className="operation-hint">
            <button className="text-button" onClick={connect}>
              Միացնել դրամապանակը
            </button>
          </p>
        )}
      {!active && <p className="operation-hint">Այս կազմակերպության մուտքն անջատված է։</p>}
      {rejecting && batch.transfer?.to === actor.orgId && (
        <Modal title="Մերժել ընդունումը" onClose={() => setRejecting(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (
                request({
                  title: 'Մերժել ընդունումը',
                  command: { type: 'reject', batchId: batch.id, note },
                })
              )
                setRejecting(false);
            }}
          >
            <p className="muted">
              Պատասխանատվությունը կմնա ուղարկողի մոտ։ Փոխանցումը կկասեցվի մինչև խնդրի լուծումը։
            </p>
            <Field label="Պատճառ">
              <textarea
                minLength={4}
                maxLength={300}
                required
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
            <div className="button-row">
              <Button onClick={() => setRejecting(false)}>Չեղարկել</Button>
              <Button type="submit" variant="danger" disabled={!allowed}>
                Գրանցել մերժումը
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function Transfers({ batch, onSelect }: { batch: Batch; onSelect: (id: string) => void }) {
  return (
    <>
      <BatchPicker batch={batch} onSelect={onSelect} />
      <Card className="operation-main">
        <div className="inline-heading">
          <div>
            <small>{batch.id}</small>
            <h2>{batch.name}</h2>
          </div>
          <BatchBadge batch={batch} />
        </div>
        <TransferPanel key={batch.id} batch={batch} />
      </Card>
    </>
  );
}

export function RoutePage({ batch, onSelect }: { batch: Batch; onSelect: (id: string) => void }) {
  const route = routeFor(batch.routeId);
  return (
    <>
      <BatchPicker batch={batch} onSelect={onSelect} />
      <section className="card">
        <div className="card-heading">
          <h2>{route.name}</h2>
          <BatchBadge batch={batch} />
        </div>
        <RouteMap batch={batch} />
        <div className="route-progress">
          {route.stops.map((stop, index) => (
            <div key={index} className={index <= batch.stage ? 'complete' : ''}>
              <span>{index < batch.stage ? <Check size={15} /> : index + 1}</span>
              <strong>{stop.city}</strong>
              <small>{stop.kind}</small>
            </div>
          ))}
        </div>
        <details className="technical-details route-technical">
          <summary>Ցուցադրական կոորդինատներ</summary>
          {route.stops.map((stop) => (
            <p key={stop.city}>
              {stop.city} · {stop.lat.toFixed(3)}, {stop.lng.toFixed(3)}
            </p>
          ))}
        </details>
      </section>
    </>
  );
}

export function Documents({ batch, onSelect }: { batch: Batch; onSelect: (id: string) => void }) {
  const { state, actor, request, notify, connect } = useApp();
  const [hashing, setHashing] = useState(false);
  const [note, setNote] = useState('');
  const alive = useRef(true);
  const uploadInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setNote('');
  }, [actor.orgId]);
  const hasIssue = ['customs', 'integrity', 'incident'].includes(batch.status);
  const permitted =
    state.access[actor.orgId] &&
    (actor.role === 'admin' ||
      actor.orgId === batch.custodianId ||
      actor.orgId === batch.manufacturerId);
  const allowed = permitted && actor.connected;
  const matches = documentMatches(batch);
  return (
    <>
      <BatchPicker batch={batch} onSelect={onSelect} />
      <div className={`operations-grid ${actor.role === 'admin' ? 'controller-documents' : ''}`}>
        <Card className="document-upload">
          <div className="inline-heading">
            <h2>
              {matches
                ? 'Փաստաթուղթը համապատասխանում է'
                : batch.document.versions.length
                  ? 'Փաստաթուղթը չի համապատասխանում'
                  : 'Փաստաթուղթը բացակայում է'}
            </h2>
            <span className={`document-state ${matches ? 'verified' : ''}`}>
              {matches ? <FileCheck2 size={24} /> : <FileWarning size={24} />}
            </span>
          </div>
          <label className={`upload-area ${!allowed || hashing ? 'disabled' : ''}`}>
            <Upload size={24} />
            <strong>{hashing ? 'Հաշվարկվում է SHA-256…' : 'Ընտրել փաստաթուղթ'}</strong>
            <span>Մինչև 5 MB · ֆայլի բովանդակությունը չի հրապարակվում</span>
            <input
              ref={uploadInput}
              type="file"
              aria-label="Վերբեռնել փաստաթուղթ"
              disabled={!allowed || hashing}
              onChange={async (event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  notify('Ֆայլը պետք է լինի մինչև 5 MB։', 'error');
                  input.value = '';
                  return;
                }
                setHashing(true);
                try {
                  const hash = await sha256(await file.arrayBuffer());
                  if (!alive.current) {
                    notify('Խմբաքանակը փոխվեց․ կրկին ընտրեք փաստաթուղթը։');
                    return;
                  }
                  request({
                    title: 'Գրանցել փաստաթղթի հեշը',
                    command: { type: 'upload', batchId: batch.id, name: file.name, hash },
                  });
                } catch {
                  notify('Ֆայլը չհաջողվեց կարդալ։ Փորձեք կրկին։', 'error');
                } finally {
                  if (alive.current) setHashing(false);
                  input.value = '';
                }
              }}
            />
          </label>
          {!permitted && (
            <p className="operation-hint">
              Ավելացնել կարող է ակտիվ պատասխանատուն, արտադրողը կամ վերահսկողը։
            </p>
          )}
          {permitted && !actor.connected && <Button onClick={connect}>Միացնել դրամապանակը</Button>}
          {permitted && !(actor.role === 'admin' && hasIssue && canResolve(batch)) && (
            <ActionBar>
              <Button
                variant="primary"
                disabled={!allowed || hashing}
                onClick={() => uploadInput.current?.click()}
              >
                <Upload size={17} />
                Ընտրել փաստաթուղթ
              </Button>
            </ActionBar>
          )}
          <button
            className="text-button"
            onClick={() => downloadBlob(referenceDocument(batch.id), `${batch.id}-original.txt`)}
          >
            <Download size={16} />
            Ներբեռնել ցուցադրական բնօրինակը
          </button>
          <details className="technical-details">
            <summary>Գրանցված SHA-256</summary>
            <code className="hash-value">{batch.document.expectedHash}</code>
          </details>
        </Card>
        {actor.role === 'admin' ? (
          <Card className="document-resolution">
            <h2>Խնդրի կարգավորում</h2>
            {hasIssue ? (
              <>
                <p className="issue-description">{batch.note}</p>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    request({
                      title: 'Հաստատել խնդրի լուծումը',
                      command: { type: 'resolve', batchId: batch.id, note },
                      onSuccess: () => setNote(''),
                    });
                  }}
                >
                  <Field label="Լուծման նկարագրություն">
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      required
                      minLength={4}
                      maxLength={300}
                      placeholder="Նկարագրեք ստուգման արդյունքը…"
                    />
                  </Field>
                  {!canResolve(batch) && (
                    <p className="operation-hint">
                      Նախ ավելացրեք բնօրինակին համապատասխան փաստաթուղթ։
                    </p>
                  )}
                  <div className={canResolve(batch) ? 'action-bar' : 'resolution-action'}>
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!allowed || !canResolve(batch)}
                    >
                      <CheckCircle2 size={17} />
                      {batch.status === 'customs'
                        ? 'Թույլատրել շարունակել երթուղին'
                        : 'Փակել խնդիրը'}
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <div className="all-clear">
                <CheckCircle2 size={24} />
                <strong>Բաց խնդիրներ չկան</strong>
              </div>
            )}
          </Card>
        ) : (
          hasIssue && (
            <p className="operation-hint document-resolution">
              Խնդրի լուծումը հաստատում է վերահսկողը։
            </p>
          )
        )}
      </div>
      <section className="card">
        <div className="card-heading">
          <h2>Փաստաթղթի տարբերակներ</h2>
        </div>
        {batch.document.versions.length ? (
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Ֆայլ</th>
                  <th>Գրանցվել է</th>
                  <th>Արդյունք</th>
                </tr>
              </thead>
              <tbody>
                {batch.document.versions.map((version, index) => (
                  <tr key={index}>
                    <td>
                      <strong>{version.name}</strong>
                      <small>Տարբերակ {index + 1}</small>
                      <details>
                        <summary>SHA-256</summary>
                        <code className="hash-value">{version.hash}</code>
                      </details>
                    </td>
                    <td data-label="Գրանցվել է">{dateTime(version.date)}</td>
                    <td>
                      <span className={`badge ${version.matches ? 'delivered' : 'incident'}`}>
                        {version.matches ? 'Համապատասխանում է' : 'Չի համապատասխանում'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Փաստաթուղթ դեռ չի ավելացվել" />
        )}
      </section>
    </>
  );
}

export function RegisterModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { actor, state, request, tx, connect, notify } = useApp();
  const allowedRoutes = routes.filter((route) => route.source === actor.orgId);
  const [input, setInput] = useState<RegisterInput>({
    name: '',
    sku: '',
    garment: 'tshirt',
    color: 'Սև',
    size: 'M',
    quantity: 100,
    composition: '100% բամբակ',
    productionDate: new Date().toISOString().slice(0, 10),
    routeId: allowedRoutes[0]?.id ?? 'am-ge',
  });
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const set = <K extends keyof RegisterInput>(key: K, value: RegisterInput[K]) =>
    setInput((current) => ({ ...current, [key]: value }));
  // Keep the draft mounted while the signing dialog is open, including Fail/Cancel.
  if (tx) return null;
  return (
    <Modal title="Նոր խմբաքանակ" onClose={onClose} wide>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          try {
            const id = nextBatchId(state);
            const expectedHash = await sha256(referenceDocument(id));
            if (!alive.current) return;
            request({
              title: 'Գրանցել նոր խմբաքանակ',
              command: { type: 'register', batchId: id, input, expectedHash },
              onSuccess: () => onCreated(id),
            });
          } catch {
            notify('Չհաջողվեց պատրաստել խմբաքանակը։ Փորձեք կրկին։', 'error');
          } finally {
            if (alive.current) setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <Field label="Ապրանքի անվանում">
            <input
              value={input.name}
              onChange={(event) => set('name', event.target.value)}
              required
              maxLength={120}
              placeholder="Օրինակ՝ բամբակյա շապիկ"
            />
          </Field>
          <Field label="Արտիկուլ / SKU">
            <input
              value={input.sku}
              onChange={(event) => set('sku', event.target.value)}
              required
              maxLength={40}
              placeholder="AR-TS-002"
            />
          </Field>
          <Field label="Տեսակ">
            <select
              value={input.garment}
              onChange={(event) => set('garment', event.target.value as RegisterInput['garment'])}
            >
              <option value="tshirt">Շապիկ</option>
              <option value="jacket">Բաճկոն</option>
              <option value="jeans">Ջինս</option>
              <option value="hoodie">Հուդի</option>
            </select>
          </Field>
          <Field label="Գույն">
            <input
              value={input.color}
              onChange={(event) => set('color', event.target.value)}
              required
              maxLength={40}
            />
          </Field>
          <Field label="Չափս">
            <select value={input.size} onChange={(event) => set('size', event.target.value)}>
              {['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36'].map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
          </Field>
          <Field label="Քանակ">
            <input
              type="number"
              min={1}
              max={1000000}
              value={input.quantity}
              onChange={(event) => set('quantity', Number(event.target.value))}
              required
            />
          </Field>
          <Field label="Բաղադրություն">
            <input
              value={input.composition}
              onChange={(event) => set('composition', event.target.value)}
              required
              maxLength={120}
            />
          </Field>
          <Field label="Արտադրության ամսաթիվ">
            <input
              type="date"
              value={input.productionDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => set('productionDate', event.target.value)}
              required
            />
          </Field>
          <label className="field span-two">
            Երթուղի
            <select value={input.routeId} onChange={(event) => set('routeId', event.target.value)}>
              {allowedRoutes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!actor.connected && <Button onClick={connect}>Միացնել դրամապանակը</Button>}
        <div className="modal-actions">
          <Button onClick={onClose}>Չեղարկել</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !actor.connected || !state.access[actor.orgId]}
          >
            {busy ? 'Պատրաստվում է…' : 'Գրանցել և ստեղծել QR'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function Participants() {
  const { state, actor, request, connect } = useApp();
  const [target, setTarget] = useState<string | null>(null);
  const org = target ? organization(target) : null;
  if (actor.role !== 'admin') return <Empty title="Այս բաժինը հասանելի է վերահսկողին։" />;
  return (
    <>
      {!actor.connected && (
        <div>
          <Button onClick={connect}>Միացնել դրամապանակը</Button>
        </div>
      )}
      <section className="card">
        <div className="table-scroll">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Կազմակերպություն</th>
                <th>Տեղադրություն</th>
                <th>Դեր</th>
                <th>Մուտք</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((item) => {
                const reason = state.access[item.id] ? accessBlockReason(state, item.id) : '';
                return (
                  <tr key={item.id}>
                    <td className="row-main-cell">
                      <span className="participant-cell">
                        <span className="avatar">{item.initials}</span>
                        <strong>{item.name}</strong>
                      </span>
                      {reason && (
                        <small id={`access-${item.id}`} className="block access-reason">
                          {reason}
                        </small>
                      )}
                    </td>
                    <td className="mobile-secondary">{item.city}</td>
                    <td className="mobile-secondary">{roleLabels[item.role]}</td>
                    <td className="row-action-cell">
                      <button
                        role="switch"
                        aria-checked={state.access[item.id]}
                        aria-label={`${item.name} մուտք`}
                        className={`toggle ${state.access[item.id] ? 'on' : ''}`}
                        disabled={!!reason || !state.access[actor.orgId] || !actor.connected}
                        aria-describedby={reason ? `access-${item.id}` : undefined}
                        onClick={() => setTarget(item.id)}
                      >
                        <span />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {org && (
        <ConfirmDialog
          title={state.access[org.id] ? 'Անջատել մասնակցի մուտքը' : 'Միացնել մասնակցի մուտքը'}
          confirmLabel="Շարունակել ստորագրմանը"
          onClose={() => setTarget(null)}
          onConfirm={() => {
            if (
              request({
                title: 'Փոխել մասնակցի մուտքը',
                command: { type: 'access', orgId: org.id, active: !state.access[org.id] },
              })
            )
              setTarget(null);
          }}
        >
          <p>
            {org.name}
            {state.access[org.id]
              ? ' այլևս չի կարող ստորագրել, ընդունել փոխանցում կամ ավելացնել փաստաթուղթ։ Նախորդ գրառումները կպահպանվեն։'
              : ' կրկին կկարողանա ստորագրել և մասնակցել փոխանցումներին։'}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

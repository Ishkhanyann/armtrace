import { useState } from 'react';
import { QrCode, Search, SlidersHorizontal } from 'lucide-react';
import { type Batch, displayStatus, organization, routeFor } from '../domain/model';
import { dateTime, statusLabels } from '../lib/format';
import { BatchBadge, Button, Empty, GarmentArt } from './UI';

export function BatchTable({
  batches,
  onDetails,
  onQR,
  compact = false,
}: {
  batches: Batch[];
  onDetails: (id: string) => void;
  onQR: (id: string) => void;
  compact?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const filtered = batches.filter(
    (b) =>
      `${b.name} ${b.id} ${b.sku} ${routeFor(b.routeId).countries}`
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase()) &&
      (status === 'all' || displayStatus(b) === status),
  );
  return (
    <section className="card batches-card">
      <div className="table-toolbar batch-toolbar">
        <label className="search-input">
          <Search size={17} />
          <input
            aria-label="Որոնել խմբաքանակ"
            placeholder="Որոնել անունով, համարով կամ երկրով…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="filter-select">
          <SlidersHorizontal size={15} />
          <select
            aria-label="Ֆիլտրել կարգավիճակով"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">Բոլոր կարգավիճակները</option>
            {Object.entries(statusLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="table-scroll">
        <table className="responsive-table">
          <thead>
            <tr>
              <th>Ապրանք / Batch ID</th>
              <th>Երթուղի</th>
              <th>Կարգավիճակ</th>
              <th>Պատասխանատու</th>
              {!compact && <th>Վերջին գրառում</th>}
              <th>
                <span className="sr-only">Գործողություններ</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((batch) => (
              <tr
                key={batch.id}
                className="batch-row"
                onClick={(event) => {
                  if (
                    !(event.target as HTMLElement).closest('button, a') &&
                    !window.getSelection()?.toString()
                  )
                    onDetails(batch.id);
                }}
              >
                <td className="row-main-cell">
                  <button
                    className="product-cell"
                    aria-label={`${batch.id} մանրամասներ`}
                    onClick={() => onDetails(batch.id)}
                  >
                    <span className={`product-thumb ${batch.garment}`}>
                      <GarmentArt type={batch.garment} />
                    </span>
                    <span>
                      <strong>{batch.name}</strong>
                      <small className="mono">{batch.id}</small>
                    </span>
                  </button>
                </td>
                <td data-label="Երթուղի" className="batch-route-cell">
                  <div className="route-cell">
                    <strong>{routeFor(batch.routeId).name}</strong>
                  </div>
                </td>
                <td>
                  <BatchBadge batch={batch} />
                </td>
                <td data-label="Պատասխանատու">
                  <span className="org-cell">
                    <i />
                    {organization(batch.custodianId).name}
                  </span>
                </td>
                {!compact && <td className="date-cell">{dateTime(batch.events.at(-1)!.date)}</td>}
                <td className="row-action-cell">
                  <div className="row-actions">
                    <button
                      className="icon-button"
                      aria-label={`${batch.id} QR կոդ`}
                      onClick={() => onQR(batch.id)}
                    >
                      <QrCode size={17} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 && (
        <Empty title="Խմբաքանակ չի գտնվել">
          <Button
            onClick={() => {
              setQuery('');
              setStatus('all');
            }}
          >
            Մաքրել զտիչները
          </Button>
        </Empty>
      )}
      {(query !== '' || status !== 'all') && (
        <div className="table-footer">
          Ցուցադրված է {filtered.length} / {batches.length} խմբաքանակ{' '}
        </div>
      )}
    </section>
  );
}

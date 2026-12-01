import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useWorkspace } from '../store';
import { batchesFor, organization } from '../domain/model';
import { activityEntries, dateTime, downloadBlob } from '../lib/format';
import { Button, Empty } from '../components/UI';

export default function Activity() {
  const { state, actor } = useWorkspace();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'events' | 'transactions'>('events');
  const batchIds = new Set(batchesFor(state.batches, actor).map((batch) => batch.id));
  const events = activityEntries(state).filter(
    (event) => actor.role === 'admin' || batchIds.has(event.batchId),
  );
  const matches = (value: string) => value.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  const filtered = events.filter((event) =>
    matches(`${event.title} ${event.batchId} ${event.city}`),
  );
  const transactions = state.transactions.filter(
    (tx) =>
      (actor.role === 'admin' || batchIds.has(tx.batchId)) &&
      matches(`${tx.title} ${tx.batchId} ${organization(tx.orgId).name}`),
  );
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Պատմություն">
        <button
          id="events-tab"
          role="tab"
          aria-controls="activity-panel"
          aria-selected={tab === 'events'}
          tabIndex={tab === 'events' ? 0 : -1}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              setTab('transactions');
              document.getElementById('transactions-tab')?.focus();
            }
          }}
          onClick={() => setTab('events')}
        >
          Իրադարձություններ
        </button>
        <button
          id="transactions-tab"
          role="tab"
          aria-controls="activity-panel"
          aria-selected={tab === 'transactions'}
          tabIndex={tab === 'transactions' ? 0 : -1}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              setTab('events');
              document.getElementById('events-tab')?.focus();
            }
          }}
          onClick={() => setTab('transactions')}
        >
          Web3 գործարքներ
        </button>
      </div>
      <section
        className="card"
        id="activity-panel"
        role="tabpanel"
        aria-labelledby={tab === 'events' ? 'events-tab' : 'transactions-tab'}
      >
        <div className="card-heading">
          <label className="search-input">
            <Search size={16} />
            <input
              placeholder="Որոնել պատմության մեջ…"
              aria-label="Որոնել իրադարձություն"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <Button
            className="small"
            onClick={() =>
              downloadBlob(
                JSON.stringify(tab === 'events' ? filtered : transactions, null, 2),
                tab === 'events' ? 'armtrace-events.json' : 'armtrace-transactions.json',
                'application/json',
              )
            }
          >
            <Download size={15} />
            Արտահանել JSON
          </Button>
        </div>
        {tab === 'events' ? (
          filtered.length ? (
            <div className="table-scroll">
              <table className="responsive-table activity-table">
                <thead>
                  <tr>
                    <th>Իրադարձություն</th>
                    <th>Խմբաքանակ</th>
                    <th>Վայր</th>
                    <th>Ամսաթիվ</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((event) => (
                    <tr key={event.id}>
                      <td>
                        <strong>{event.title}</strong>
                        <details>
                          <summary>Մանրամասներ</summary>
                          <p className="mobile-event-title">{event.title}</p>
                          <code className="hash-value">{event.hash}</code>
                        </details>
                      </td>
                      <td>{event.batchId}</td>
                      <td className="mobile-secondary">{event.city}</td>
                      <td className="mobile-secondary">{dateTime(event.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Իրադարձություն չի գտնվել" />
          )
        ) : transactions.length ? (
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Գործողություն</th>
                  <th>Կազմակերպություն</th>
                  <th>Ամսաթիվ</th>
                  <th>Արդյունք</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx, index) => (
                  <tr key={`${tx.id}-${index}`}>
                    <td>
                      <strong>{tx.title}</strong>
                      <small>{tx.batchId}</small>
                      <details>
                        <summary>Գործարքի հեշ</summary>
                        <code className="hash-value">{tx.hash}</code>
                      </details>
                    </td>
                    <td>{organization(tx.orgId).name}</td>
                    <td className="mobile-secondary">{dateTime(tx.date)}</td>
                    <td>
                      <span
                        className={`badge ${tx.status === 'success' ? 'delivered' : 'incident'}`}
                      >
                        {tx.status === 'success' ? 'Success' : 'Fail / Reverted'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Գործարքներ դեռ չկան" />
        )}
      </section>
    </>
  );
}

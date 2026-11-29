import { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Package, ScanLine, Search } from 'lucide-react';
import { type Batch, publicPassport } from '../domain/model';
import { Button, Card, GarmentArt } from '../components/UI';
import { parseBatchLookup, publicStatusLabels, shortDate } from '../lib/format';

export default function Passport({
  batch,
  missingId,
  onLookup,
  onScan,
}: {
  batch?: Batch;
  missingId?: string;
  onLookup: (id: string) => void;
  onScan: () => void;
}) {
  const [lookup, setLookup] = useState('');
  const [error, setError] = useState('');
  const passport = batch ? publicPassport(batch) : null;
  return (
    <main className="consumer-main">
      {!passport ? (
        <Card>
          <h1>Ապրանքը չի գտնվել</h1>
          <p className="muted">{missingId || 'Ստուգեք խմբաքանակի համարը։'}</p>
        </Card>
      ) : (
        <>
          <section className="passport-product card">
            <div className={`passport-art ${passport.garment}`}>
              <GarmentArt type={passport.garment} />
            </div>
            <div className="passport-info">
              <h1>{passport.name}</h1>
              <div
                className={`consumer-status ${['customs', 'integrity', 'incident'].includes(passport.status) ? 'delayed' : ''}`}
              >
                <Package size={22} />
                <strong>{publicStatusLabels[passport.status]}</strong>
              </div>
              <p className="article">
                {passport.sku} · {passport.color} · {passport.size}
              </p>
              <dl className="product-facts">
                <div>
                  <dt>Բաղադրություն</dt>
                  <dd>{passport.composition}</dd>
                </div>
                <div>
                  <dt>Արտադրող</dt>
                  <dd>{passport.manufacturer}</dd>
                </div>
                <div>
                  <dt>Ծագման երկիր</dt>
                  <dd>{passport.origin}</dd>
                </div>
                <div>
                  <dt>Արտադրվել է</dt>
                  <dd>{shortDate(passport.productionDate)}</dd>
                </div>
              </dl>
            </div>
          </section>
          <section className="card">
            <div className="card-heading">
              <h2>Ապրանքի ճանապարհը</h2>
            </div>
            <div className="consumer-route">
              {passport.route.map((stop, index) => (
                <div key={index} className={stop.complete ? 'complete' : ''}>
                  <span>{stop.complete ? <Check size={18} /> : index + 1}</span>
                  <strong>{stop.city}</strong>
                  <small>{stop.country}</small>
                  <em>{stop.complete ? 'Գրանցված է' : 'Սպասվում է'}</em>
                </div>
              ))}
            </div>
          </section>
          <Card>
            <h2>Պատմության կարևոր պահերը</h2>
            <div className="public-events">
              {passport.milestones.map((event, index) => (
                <div key={index}>
                  <span>
                    <CheckCircle2 size={18} />
                  </span>
                  <strong>
                    {event.title}
                    <small>{event.city}</small>
                  </strong>
                  <time>{shortDate(event.date)}</time>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
      <form
        className="passport-lookup"
        onSubmit={(event) => {
          event.preventDefault();
          const id = parseBatchLookup(lookup);
          if (id) {
            setError('');
            onLookup(id);
          } else setError('Մուտքագրեք ճիշտ խմբաքանակի համարը։');
        }}
      >
        <label htmlFor="public-lookup">Գտնել այլ խմբաքանակ</label>
        <div>
          <Search size={17} />
          <input
            id="public-lookup"
            value={lookup}
            onChange={(event) => {
              setLookup(event.target.value);
              setError('');
            }}
            placeholder="AT-2026-001"
            required
          />
          <button aria-label="Գտնել ապրանքը" className="icon-button">
            <ArrowRight size={19} />
          </button>
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <Button className="full" onClick={onScan}>
          <ScanLine size={16} />
          Սկանավորել այլ QR
        </Button>
      </form>
      <footer className="consumer-footer">
        <span>Ուսումնական ցուցադրություն</span>
      </footer>
    </main>
  );
}

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { type Batch, routeFor } from '../domain/model';
import { BatchBadge, Card, Empty, GarmentArt, RowList } from '../components/UI';
import { TransferPanel } from './Operations';
import { ProductPassport } from './Passport';

export function Inventory({ batches }: { batches: Batch[] }) {
  if (!batches.length) return <Empty title="Ձեր խանութի համար խմբաքանակներ դեռ չկան։" />;
  return (
    <Card>
      <RowList>
        {batches.map((batch) => {
          const stop = routeFor(batch.routeId).stops[batch.stage];
          return (
            <a className="task-row inventory-row" key={batch.id} href={`#/inventory/${batch.id}`}>
              <span className={`product-thumb ${batch.garment}`}>
                <GarmentArt type={batch.garment} />
              </span>
              <div>
                <strong>{batch.name}</strong>
                <small>
                  {batch.id} · {batch.color} · {batch.size}
                </small>
                <small>
                  {stop.city}, {stop.country}
                </small>
              </div>
              <BatchBadge batch={batch} />
              <ArrowRight size={18} />
            </a>
          );
        })}
      </RowList>
    </Card>
  );
}

export function InventoryProduct({ batch, orgId }: { batch: Batch; orgId: string }) {
  return (
    <>
      <a className="text-button inventory-back" href="#/inventory">
        <ArrowLeft size={16} /> Վերադառնալ իմ ապրանքներին
      </a>
      {batch.transfer?.to === orgId && !batch.note && (
        <Card>
          <h2>Խմբաքանակի ընդունում</h2>
          <TransferPanel batch={batch} />
        </Card>
      )}
      <ProductPassport batch={batch} inventory />
    </>
  );
}

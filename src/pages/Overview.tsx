import { ArrowRight, PackageCheck, PenLine, TriangleAlert } from 'lucide-react';
import { useWorkspace } from '../store';
import { batchesFor, organization } from '../domain/model';
import { attentionItems } from '../lib/attention';
import { Button, Card, Empty, RowList } from '../components/UI';

export default function Overview({
  onDetails,
  onAction,
}: {
  onDetails: (id: string) => void;
  onAction: (id: string, page: 'transfers' | 'documents') => void;
}) {
  const { state, actor } = useWorkspace();
  const batches = batchesFor(state.batches, actor);
  const tasks = attentionItems(state, actor);
  const waiting = batches.filter((batch) => batch.transfer?.from === actor.orgId && !batch.note);
  return (
    <>
      <div className="summary-line" aria-label="Ամփոփում">
        <span>
          <strong>{batches.filter((batch) => batch.status === 'in_transit').length}</strong>{' '}
          ճանապարհին
        </span>
        <span>
          <strong>{batches.filter((batch) => batch.status === 'delivered').length}</strong> առաքված
        </span>
        <span>
          <strong>{batches.filter((batch) => batch.transfer && !batch.note).length}</strong> սպասում
          են ընդունման
        </span>
      </div>
      <Card>
        <h2>{actor.role === 'admin' ? 'Ուշադրության կարիք' : 'Ձեր անելիքները'}</h2>
        {tasks.length ? (
          <RowList>
            {tasks.map((task) => {
              const Icon =
                task.kind === 'issue'
                  ? TriangleAlert
                  : task.kind === 'incoming'
                    ? PackageCheck
                    : PenLine;
              return (
                <button
                  className="task-row"
                  key={task.key}
                  onClick={() => onAction(task.batchId, task.page)}
                >
                  <Icon size={20} />
                  <div>
                    <strong>{task.title}</strong>
                    <small>{task.detail}</small>
                    <small>
                      {task.kind === 'incoming'
                        ? 'Սպասում է ձեր ընդունմանը'
                        : task.kind === 'transfer'
                          ? 'Պատրաստ է փոխանցման'
                          : ''}
                    </small>
                  </div>
                  <ArrowRight size={18} />
                </button>
              );
            })}
          </RowList>
        ) : (
          <Empty title="Այս պահին անելիքներ չկան։" />
        )}
      </Card>
      {waiting.length > 0 && (
        <details className="waiting-transfers">
          <summary>Սպասում են ստացողին · {waiting.length}</summary>
          <RowList>
            {waiting.map((batch) => (
              <button className="task-row" key={batch.id} onClick={() => onDetails(batch.id)}>
                <div>
                  <strong>{batch.name}</strong>
                  <small>
                    {batch.id} · {organization(batch.transfer!.to).name}
                  </small>
                </div>
                <ArrowRight size={18} />
              </button>
            ))}
          </RowList>
        </details>
      )}
      <div>
        <Button
          onClick={() => {
            location.hash = '/batches';
          }}
        >
          Բացել խմբաքանակները <ArrowRight size={16} />
        </Button>
      </div>
    </>
  );
}

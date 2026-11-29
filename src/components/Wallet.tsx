import { useState } from 'react';
import { Check, Droplets, ExternalLink, ShieldCheck, Wallet, XCircle } from 'lucide-react';
import { GAS_FEE, useApp } from '../store';
import { organization, walletAddress } from '../domain/model';
import { shortHash } from '../lib/format';
import { CopyButton, Modal } from './UI';

export function WalletControl({ publicView = false }: { publicView?: boolean }) {
  const { actor, state, connect, disconnect, faucet, notify } = useApp();
  const [open, setOpen] = useState(false);
  const connected = actor.connected && !publicView;
  return (
    <>
      <button
        className={`button wallet-button ${connected ? 'connected' : 'secondary'}`}
        onClick={() => setOpen(true)}
      >
        <Wallet size={16} />
        {connected ? (
          <>
            <span className="mono">{shortHash(walletAddress(actor.orgId))}</span>
            <span className="wallet-balance">
              {(state.balances[actor.orgId] ?? 0).toFixed(3)} MOCK-ETH
            </span>
          </>
        ) : (
          'Connect Wallet'
        )}
      </button>
      {open && (
        <Modal
          title={connected ? 'Ձեր դրամապանակը' : 'Միացնել դրամապանակը'}
          onClose={() => setOpen(false)}
        >
          {publicView || actor.role === 'consumer' ? (
            <>
              <div className="info-box">Ապրանքի պատմությունը դիտելու համար դրամապանակ պետք չէ։</div>
              <button className="button primary full" onClick={() => setOpen(false)}>
                Շարունակել դիտումը
              </button>
            </>
          ) : (
            <>
              <div className="wallet-account">
                <span className="avatar">{organization(actor.orgId).initials}</span>
                <div>
                  <strong>{organization(actor.orgId).name}</strong>
                  <small className="mono">{shortHash(walletAddress(actor.orgId))}</small>
                </div>
                {actor.connected && (
                  <CopyButton
                    value={walletAddress(actor.orgId)}
                    label="Պատճենել հասցեն"
                    onResult={(copied) =>
                      notify(
                        copied ? 'Հասցեն պատճենված է։' : 'Պատճենումը հասանելի չէ։',
                        copied ? 'success' : 'error',
                      )
                    }
                  />
                )}
              </div>
              {actor.connected ? (
                <>
                  <div className="balance-card">
                    <span>Փորձնական հաշվեկշիռ</span>
                    <strong>
                      {(state.balances[actor.orgId] ?? 0).toFixed(3)} <small>MOCK-ETH</small>
                    </strong>
                  </div>
                  <button
                    className="button secondary full"
                    onClick={faucet}
                    disabled={!state.access[actor.orgId]}
                  >
                    <Droplets size={17} />
                    Faucet · ստանալ 1 MOCK-ETH
                  </button>
                  <button
                    className="text-button full"
                    onClick={() => {
                      disconnect();
                      setOpen(false);
                    }}
                  >
                    Անջատել դրամապանակը
                  </button>
                </>
              ) : (
                <button
                  className="button primary full"
                  disabled={!state.access[actor.orgId]}
                  onClick={() => {
                    connect();
                    setOpen(false);
                  }}
                >
                  Միացնել փորձնական դրամապանակը <ExternalLink size={15} />
                </button>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

export function TransactionModal() {
  const { tx, state, confirm, closeTransaction, notify } = useApp();
  const [fail, setFail] = useState(false);
  if (!tx) return null;
  const batchId = 'batchId' in tx.command ? tx.command.batchId : 'Նոր գրառում';
  const uploadMatches =
    tx.command.type === 'upload' &&
    state.batches.find((batch) => batch.id === batchId)?.document.expectedHash === tx.command.hash;
  return (
    <Modal
      title="Գործարքի հաստատում"
      onClose={() => {
        closeTransaction();
        setFail(false);
      }}
      locked={tx.phase === 'pending'}
    >
      {tx.phase === 'review' && (
        <>
          <h3 className="center">{tx.title}</h3>
          <dl className="transaction-details">
            <div>
              <dt>Կազմակերպություն</dt>
              <dd>{organization(tx.actor.orgId).name}</dd>
            </div>
            <div>
              <dt>Խմբաքանակ</dt>
              <dd className="mono">{batchId}</dd>
            </div>
            <div>
              <dt>Ցանց</dt>
              <dd>
                <span className="network-dot" />
                ArmTrace Demo
              </dd>
            </div>
            <div>
              <dt>Gas fee</dt>
              <dd>{GAS_FEE} MOCK-ETH</dd>
            </div>
          </dl>
          <details className="simulation-options">
            <summary>Ցուցադրության կարգավորում</summary>
            <label>
              <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
              Սիմուլյացնել Fail / Reverted
            </label>
          </details>
          <div className="button-row">
            <button
              className="button secondary"
              onClick={() => {
                closeTransaction();
                setFail(false);
              }}
            >
              Չեղարկել
            </button>
            <button
              className="button primary"
              onClick={() => {
                confirm(fail);
                setFail(false);
              }}
            >
              Ստորագրել և հաստատել
            </button>
          </div>
        </>
      )}
      {tx.phase === 'pending' && (
        <div className="transaction-result" role="status">
          <div className="mining">
            <span />
            <ShieldCheck size={34} />
          </div>
          <h3>Mining Transaction…</h3>
          <p>Սպասում ենք սիմուլյացված հաստատմանը։</p>
          <span className="badge in_transit">Pending</span>
        </div>
      )}
      {tx.phase === 'success' && (
        <div className="transaction-result">
          <span className="result-icon success">
            <Check size={36} />
          </span>
          <h3>Գործարքը հաստատված է</h3>
          <p>
            {tx.command.type === 'upload'
              ? uploadMatches
                ? 'Փաստաթուղթը համապատասխանում է բնօրինակին։'
                : 'Փաստաթուղթը չի համապատասխանում բնօրինակին։'
              : 'Փոփոխությունը գրանցվել է պատմության մեջ։'}
          </p>
          <span className="badge delivered">Success</span>
          <div className="hash-line">
            <code title={tx.hash}>{shortHash(tx.hash)}</code>
            <CopyButton
              value={tx.hash}
              label="Պատճենել հեշը"
              onResult={(copied) =>
                notify(
                  copied ? 'Հեշը պատճենված է։' : 'Պատճենումը հասանելի չէ։',
                  copied ? 'success' : 'error',
                )
              }
            />
          </div>
          <button className="button primary full" onClick={closeTransaction}>
            Պատրաստ է
          </button>
        </div>
      )}
      {tx.phase === 'failed' && (
        <div className="transaction-result">
          <span className="result-icon failed">
            <XCircle size={36} />
          </span>
          <h3>Գործարքը չի կատարվել</h3>
          <p role="alert">{tx.error}</p>
          <span className="badge incident">Fail / Reverted</span>
          <p className="fine-print">Տվյալներն ու հաշվեկշիռը չեն փոխվել։</p>
          <button className="button secondary full" onClick={closeTransaction}>
            Վերադառնալ
          </button>
        </div>
      )}
    </Modal>
  );
}

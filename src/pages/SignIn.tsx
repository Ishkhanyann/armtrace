import { ArrowRight, LogOut, Package, Wallet } from 'lucide-react';
import { useApp } from '../store';
import { demoAccounts } from '../lib/session';
import { roleLabels, shortHash } from '../lib/format';
import { Button, Card } from '../components/UI';

export function Brand({ href }: { href: string }) {
  return (
    <a href={href} className="brand">
      <span>
        <Package size={25} strokeWidth={1.8} />
      </span>
      <div>
        arm<span>trace</span>
      </div>
    </a>
  );
}

export default function SignIn({ onSelect }: { onSelect: (id: string) => void }) {
  const { session, state } = useApp();
  const { address, connecting, connect, error, logout } = session;
  return (
    <main className="sign-in">
      <Brand href="#/login" />
      <Card className="sign-in-card">
        <h1>{address ? 'Ընտրեք փորձնական հաշիվը' : 'Մուտք ArmTrace'}</h1>
        {address ? (
          <>
            <p className="muted">
              MetaMask · <span className="mono">{shortHash(address)}</span>
            </p>
            <div className="demo-accounts">
              {demoAccounts.map((org) => (
                <button
                  className="demo-account"
                  key={org.id}
                  disabled={!state.access[org.id]}
                  onClick={() => onSelect(org.id)}
                >
                  <span className="avatar">{org.initials}</span>
                  <span>
                    <strong>{org.name}</strong>
                    <small>
                      {roleLabels[org.role]}
                      {!state.access[org.id] && ' · Մուտքն անջատված է'}
                    </small>
                  </span>
                  <ArrowRight size={17} />
                </button>
              ))}
            </div>
            <Button className="full" onClick={logout}>
              <LogOut size={16} /> Դուրս գալ
            </Button>
          </>
        ) : (
          <>
            <p className="muted">Միացրեք դրամապանակը՝ Ձեր փորձնական հաշիվ մուտք գործելու համար։</p>
            <Button
              className="full"
              variant="primary"
              onClick={() => void connect()}
              disabled={connecting}
            >
              <Wallet size={18} /> {connecting ? 'Սպասում ենք MetaMask-ին…' : 'Միացնել MetaMask-ը'}
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </Card>
      <a className="text-button" href="#/passport/AT-2026-001">
        Դիտել ապրանքի հանրային անձնագիրը <ArrowRight size={16} />
      </a>
    </main>
  );
}

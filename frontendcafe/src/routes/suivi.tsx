import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { Coffee, ClipboardCheck, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageTitle } from '@/components/shared/RoleGuard';
import { useLiveUpdates } from '@/hooks/use-live-updates';
import { api, type GuestOrderStatus, type GuestOrderTracking } from '@/services/api';
import { formatPrice, useStore } from '@/lib/store';

export const Route = createFileRoute('/suivi')({ component: SuiviRoute });
function SuiviRoute() {
  const { role, authLoading } = useStore();
  if (authLoading) return null;
  if (role) return <Navigate to={role === 'client' ? '/client' : role === 'serveur' ? '/serveur' : '/gerant'} replace />;
  return <SuiviVisiteur />;
}
const steps = [
  { key: 'en_attente', label: 'Reçue' },
  { key: 'acceptee', label: 'Acceptée' },
  { key: 'en_preparation', label: 'Préparation' },
  { key: 'prete', label: 'Prête' },
  { key: 'servie', label: 'Servie par le serveur' },
];
function SuiviVisiteur() {
  const [trackingToken, setTrackingToken] = useState('');
  const [guestName, setGuestName] = useState('');
  const [order, setOrder] = useState<GuestOrderStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('smartcafe_guest_order') || 'null') as GuestOrderTracking | null;
      if (saved?.trackingToken) { setTrackingToken(saved.trackingToken); setGuestName(saved.guestName || ''); }
    } catch { /* Browser storage unavailable; the form remains accessible. */ }
  }, []);
  const load = useCallback(async (silent = false) => {
    if (guestName.trim().length < 2 || !trackingToken.trim()) return;
    if (!silent) setLoading(true);
    try {
      const result = await api.trackGuestOrder({ trackingToken: trackingToken.trim().toUpperCase(), guestName: guestName.trim() });
      setOrder(result); setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Suivi indisponible'); if (!silent) setOrder(null); }
    finally { if (!silent) setLoading(false); }
  }, [trackingToken, guestName]);
  useEffect(() => {
    if (guestName.trim().length < 2 || !(/^[a-f0-9]{64}$/i.test(trackingToken.trim()) || /^[A-HJ-NP-Z2-9]{10}$/.test(trackingToken.trim().toUpperCase()))) return;
    void load(true);

  }, [trackingToken, guestName, load]);
  useLiveUpdates(() => load(true), guestName.trim().length >= 2 && trackingToken.trim().length >= 10);
  const finished = order && (order.status === 'annulee' || (['servie', 'payee'].includes(order.status) && ['paye', 'rembourse'].includes(order.paymentStatus)));
  const currentStage = order ? (order.status === 'payee' ? 4 : steps.findIndex(s => s.key === order.status)) : -1;
  return <div className="mx-auto max-w-4xl px-4 py-12">
    <PageTitle title="Suivre ma commande" />
    <form className="grid gap-3 rounded-[1.75rem] border bg-card p-5 shadow-soft sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void load(); }}>
      <label className="text-sm font-medium">Nom complet<Input className="mt-2" placeholder="Nom indiqué lors de la commande" required minLength={2} value={guestName} maxLength={100} onChange={e => setGuestName(e.target.value)} /></label>
      <label className="text-sm font-medium">Code privé<Input className="mt-2 font-mono uppercase tracking-widest" placeholder="Ex. K7M4P9R2TX" required value={trackingToken} maxLength={64} autoComplete="off" onChange={e => setTrackingToken(e.target.value.toUpperCase())} /></label>
      <Button type="submit" disabled={loading} className="self-end sm:col-span-2"><RefreshCw className="mr-2 h-4 w-4"/>{loading ? 'Recherche…' : 'Actualiser'}</Button>
    </form>
    {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
    {order && <article className="mt-8 overflow-hidden rounded-[2rem] border bg-card shadow-lg">
      <div className="bg-gradient-to-br from-[#211710] via-[#39261b] to-[#201713] px-5 py-12 text-center text-white">
        <Coffee className="mx-auto mb-4 h-12 w-12 text-[#e8b98a]" />
        <h2 className="font-serif text-3xl font-semibold sm:text-4xl">{order.status === 'annulee' ? 'Commande annulée' : order.status === 'en_attente' ? 'Commande bien reçue !' : order.status === 'acceptee' ? 'Commande acceptée' : order.status === 'en_preparation' ? 'Votre café est en préparation' : order.status === 'prete' ? 'Votre commande est prête !' : 'Votre café a été servi'}</h2>
        {order.status !== 'annulee' && <div className="mx-auto mt-9 grid max-w-xl grid-cols-4 gap-2">{steps.map((s, i) => <div key={s.key}>
          <div className={`h-2 rounded-full ${i <= currentStage ? 'bg-[#e5b182]' : 'bg-white/20'}`} />
          <div className={`mt-3 text-[10px] font-semibold uppercase tracking-wide sm:text-xs ${i <= currentStage ? 'text-[#e8bb93]' : 'text-white/50'}`}>{s.label}</div>
        </div>)}</div>}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="rounded-full bg-white/10 px-3 py-2">{order.reference}</span>
          <span className="rounded-full bg-[#e5b182] px-3 py-2 font-semibold text-[#24160f]">{order.status.replaceAll('_', ' ')}</span>
          <span className="rounded-full border border-white/30 px-3 py-2">Paiement : {order.paymentStatus.replaceAll('_', ' ')}</span>
        </div>
      </div>
      <div className="space-y-3 p-6">
        <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><ClipboardCheck className="h-4 w-4"/> Votre commande</h3><strong>{formatPrice(order.total)}</strong></div>
        {order.items.map((item, index) => <div key={`${item.productName}-${index}`} className="flex justify-between border-b py-2 text-sm"><span>{item.quantity} × {item.productName}</span><span>{formatPrice(item.unitPrice * item.quantity)}</span></div>)}
        {finished && <div className="rounded-xl bg-secondary p-4 text-sm">Cette commande est terminée. <Link to="/menu" className="font-semibold text-primary underline">Passer une nouvelle commande</Link></div>}
      </div>
    </article>}
    {!order && !error && <div className="mt-8 rounded-2xl border border-dashed bg-card/80 p-10 text-center text-muted-foreground"><Coffee className="mx-auto mb-3 h-8 w-8"/> Saisissez votre nom complet et votre code privé pour consulter la préparation.</div>}
  </div>;
}

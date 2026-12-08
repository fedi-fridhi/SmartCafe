import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type ComplaintRecord, type NotificationRecord } from '@/services/api';
import { useLiveUpdates } from '@/hooks/use-live-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

type Booking = { reference:string; code:string };
const statuses = { OPEN:'Ouverte', IN_PROGRESS:'En cours', RESOLVED:'Résolue', CLOSED:'Clôturée' };
const date = (value: string) => new Date(value).toLocaleString('fr-TN',{timeZone:'Africa/Tunis'});

export function CustomerMessages({ manager = false, booking }: {manager?:boolean; booking?:Booking}) {
  const [complaints,setComplaints] = useState<ComplaintRecord[]>([]);
  const [notifications,setNotifications] = useState<NotificationRecord[]>([]);
  const [count,setCount] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const reference = booking?.reference;
  const code = booking?.code;
  const refresh = useCallback(async () => {
    try {
      if (reference && code) setComplaints(await api.guestComplaints(reference,code));
      else {
        const [rows,notes,unread] = await Promise.all([api.listComplaints(manager),manager ? api.getNotifications() : api.getMyNotifications(),api.notificationCount(manager)]);
        setComplaints(rows); setNotifications(notes); setCount(unread.count);
      }
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Chargement impossible'); }
  },[manager,reference,code]);
  useEffect(() => { void refresh(); },[refresh]);
  useLiveUpdates(refresh,!booking);

  async function act(operation: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try { await operation(); await refresh(); }
    catch(e) { toast.error(e instanceof Error ? e.message : 'Enregistrement impossible'); }
    finally { setBusy(false); }
  }
  function submit(event:FormEvent<HTMLFormElement>, id?:number) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void act(async () => {
      if (id) await api.replyComplaint(id,String(data.get('status')),String(data.get('response') || '') || undefined);
      else {
        const subject = String(data.get('subject')), description = String(data.get('description'));
        if (booking) await api.sendGuestComplaint(booking.reference,booking.code,subject,description);
        else await api.createComplaint(subject,description);
      }
      form.reset();
      toast.success('Enregistré');
    });
  }
  return <details className="my-4 rounded-2xl border bg-card p-4">
    <summary className="cursor-pointer font-semibold">{booking ? 'Contacter le gérant' : `Notifications (${count} non lues) et réclamations`}</summary>
    {error && <p role="alert">{error}</p>}
    {!booking && <section className="my-4 space-y-2">
      <h2 className="font-semibold">Notifications</h2>
      {count > 0 && <Button variant="outline" disabled={busy} onClick={()=>void act(()=>api.readAllNotifications(manager))}>Tout marquer comme lu</Button>}
      {notifications.map(n=><article className="border-t py-2" key={n.id}><strong>{n.title}</strong> · {date(n.createdAt)}<p>{n.message}</p>{!n.readAt && <Button size="sm" variant="outline" disabled={busy} onClick={()=>void act(()=>manager ? api.markNotificationRead(n.id) : api.markMyNotificationRead(n.id))}>Marquer comme lu</Button>}</article>)}
    </section>}
    <h2 className="mt-4 font-semibold">Réclamations</h2>
    {!manager && <form className="my-3 grid gap-2" onSubmit={e=>submit(e)}>
      <label>Sujet<Input name="subject" required minLength={3} maxLength={120}/></label>
      <label>Description<textarea className="block w-full rounded border p-2" name="description" required minLength={5} maxLength={4000}/></label>
      <Button disabled={busy}>Envoyer au gérant</Button>
    </form>}
    {booking && <Button variant="outline" onClick={()=>void refresh()}>Actualiser les réponses</Button>}
    {complaints.map(c=><article className="my-2 border-t py-2" key={c.id}><strong>#{c.id} · {c.subject}</strong><p>{date(c.createdAt)} · {statuses[c.status as keyof typeof statuses]}</p><p>{c.description}</p>{c.response && <p>Réponse du gérant{c.respondedAt && ' · '+date(c.respondedAt)} — {c.response}</p>}
      {manager && <form key={c.status+'-'+c.respondedAt} className="mt-2 grid gap-2" onSubmit={e=>submit(e,c.id)}>
        <label>Statut <select name="status" defaultValue={c.status}>{Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>Réponse<textarea name="response" maxLength={4000} className="block w-full rounded border p-2"/></label><Button disabled={busy}>Enregistrer</Button>
      </form>}
    </article>)}
  </details>;
}

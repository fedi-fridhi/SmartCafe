// Read-only POST endpoints (including guest tracking) must never trigger another refresh.
export function mutationEvent(method: string, path: string, status?: string): string | undefined {
  if (method === 'POST') {
    if (path === '/api/payments/request' || path === '/api/payments/guest/request') return 'payment.requested';
    if (/^\/api\/payments\/\d+\/confirm$/.test(path)) return 'payment.completed';
    if (/^\/api\/payments\/\d+\/fail$/.test(path)) return status === 'CANCELLED' ? 'payment.cancelled' : 'payment.failed';
    if (/^\/api\/orders(?:\/guest)?$/.test(path)) return 'order.created';
    if (/^\/api\/orders\/\d+\/payments$/.test(path)) return 'payment.completed';
    if (/^\/api\/orders\/\d+\/refund$/.test(path)) return 'payment.refunded';
    if (/^\/api\/complaints\/(?:guest\/(?:order\/)?)?\d+\/replies$/.test(path)) return 'complaint.created';
    if (path === '/api/complaints' || path === '/api/complaints/guest' || path === '/api/complaints/guest/order') return 'complaint.created';
    if (path === '/api/reservations') return 'reservation.created';
    if (path === '/api/reservations/guest/cancel') return 'reservation.cancelled';
    if (/^\/api\/tables\/\d+\/departure$/.test(path)) return 'table.status.updated';
  }
  if (method === 'PATCH') {
    if (/^\/api\/complaints\/\d+$/.test(path)) return 'complaint.replied';
    if (/^\/api\/orders\/\d+\/status$/.test(path)) return status === 'prete' ? 'order.ready' : 'order.updated';
    if (/^\/api\/reservations\/\d+\/confirm$/.test(path)) return 'reservation.accepted';
    if (/^\/api\/reservations\/\d+\/refuse$/.test(path)) return 'reservation.rejected';
    if (/^\/api\/(?:client\/)?reservations\/\d+\/cancel$/.test(path)) return 'reservation.cancelled';
  }
  if (!['PATCH','DELETE','POST','PUT'].includes(method)) return;
  if (/^\/api\/tables(?:\/|$)/.test(path)) return 'table.status.updated';
  if (/^\/api\/(?:products|coffee-flavors)(?:\/|$)/.test(path)) return 'product.updated';
  if (method === 'PATCH' && /^\/api\/reservations\/\d+(?:\/complete)?$/.test(path)) return 'reservation.updated';
}

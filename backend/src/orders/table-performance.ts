import { BadRequestException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { policyFromEnv } from '../reservations/reservation-policy.js';

function minutes(value: string) {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

// Dates inclusives, interprétées dans le même calendrier MySQL que la caisse.
export async function tablePerformance(db: DataSource, from: string, to: string) {
  for (const value of [from, to]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Date invalide');
    const day = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) throw new BadRequestException('Date invalide');
  }
  if (to < from || Date.parse(to) - Date.parse(from) > 366 * 86400000) throw new BadRequestException('Choisissez une période de 367 jours maximum');
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const policy = policyFromEnv(process.env);
  const openMinutes = Math.max(1, (minutes(policy.close) - minutes(policy.open)) * days);
  return db.query(`SELECT t.table_number AS tableNumber,
    COALESCE(b.bookings,0) AS bookings, COALESCE(b.guests,0) AS bookedGuests,
    COALESCE(o.orders,0) AS orders, COALESCE(p.revenue,0) AS revenue,
    COALESCE(p.tips,0) AS tips, p.averageBasket,
    c.costOfGoods, IF(c.costOfGoods IS NULL, NULL, ROUND(COALESCE(p.revenue,0) - c.costOfGoods, 2)) AS grossProfit,
    COALESCE(occ.occupancyMinutes,0) AS occupancyMinutes,
    ROUND(100 * COALESCE(occ.occupancyMinutes,0) / ?, 1) AS occupancyRate,
    occ.averageOccupationMinutes
    FROM cafe_tables t
    LEFT JOIN (SELECT table_id,COUNT(*) AS bookings,
      SUM(IF(status IN ('confirmee','terminee'),party_size,0)) AS guests FROM reservations
      WHERE starts_at>=? AND starts_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY table_id) b ON b.table_id=t.id
    LEFT JOIN (SELECT table_id,COUNT(*) AS orders FROM orders WHERE created_at>=?
      AND created_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY table_id) o ON o.table_id=t.id
    LEFT JOIN (SELECT z.table_id,SUM(z.net) AS revenue,SUM(z.tip) AS tips,
      ROUND(SUM(IF(z.paid=1,z.net,0))/NULLIF(SUM(z.paid),0),2) AS averageBasket
      FROM (SELECT ord.table_id,ord.id,SUM(IF(r.kind='payment',r.amount,-r.amount)) AS net,
        SUM(IF(r.kind='payment',r.tip,-r.tip)) AS tip,
        IF(SUM(IF(r.kind='payment',r.amount,-r.amount))=ord.total,1,0) AS paid
        FROM payment_records r JOIN orders ord ON ord.id=r.order_id WHERE r.created_at>=?
        AND r.created_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY ord.table_id,ord.id,ord.total) z GROUP BY z.table_id) p ON p.table_id=t.id
    LEFT JOIN (SELECT ord.table_id,
      IF(SUM(i.unit_cost IS NULL)>0, NULL, ROUND(SUM(i.quantity * i.unit_cost), 2)) AS costOfGoods
      FROM order_items i JOIN orders ord ON ord.id=i.order_id AND ord.payment_status='paye'
      WHERE EXISTS (SELECT 1 FROM payment_records r WHERE r.order_id=ord.id AND r.kind='payment'
        AND r.created_at>=? AND r.created_at<DATE_ADD(?,INTERVAL 1 DAY))
      GROUP BY ord.table_id) c ON c.table_id=t.id
    LEFT JOIN (SELECT table_id, SUM(duration_minutes) AS occupancyMinutes,
      ROUND(AVG(duration_minutes), 1) AS averageOccupationMinutes
      FROM table_occupancy_sessions WHERE ended_at>=? AND ended_at<DATE_ADD(?,INTERVAL 1 DAY)
      GROUP BY table_id) occ ON occ.table_id=t.id
    WHERE t.archived=0 OR b.bookings IS NOT NULL OR o.orders IS NOT NULL OR p.revenue IS NOT NULL
    ORDER BY t.table_number`, [openMinutes, from, to, from, to, from, to, from, to, from, to]);
}

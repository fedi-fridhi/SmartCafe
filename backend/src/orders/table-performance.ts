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
  return db.query(`WITH settled AS (
    SELECT ord.id,ord.table_id,ord.total
    FROM orders ord JOIN payment_records pay ON pay.order_id=ord.id AND pay.kind='payment'
    WHERE ord.status<>'annulee' AND EXISTS (SELECT 1 FROM payment_records r WHERE r.order_id=ord.id AND r.kind='payment'
      AND r.created_at>=? AND r.created_at<DATE_ADD(?,INTERVAL 1 DAY))
    GROUP BY ord.id,ord.table_id,ord.total
    HAVING SUM(pay.amount)=ord.total AND MAX(pay.created_at)>=? AND MAX(pay.created_at)<DATE_ADD(?,INTERVAL 1 DAY)
  ) SELECT t.table_number AS tableNumber,
    COALESCE(b.bookings,0) AS bookings, COALESCE(b.guests,0) AS bookedGuests,
    COALESCE(o.orders,0) AS orders, ROUND(COALESCE(s.sales,0)-COALESCE(p.refunds,0),2) AS revenue,
    COALESCE(p.receipts,0) AS receipts, COALESCE(p.refunds,0) AS refunds,
    ROUND(COALESCE(p.receipts,0)-COALESCE(p.refunds,0),2) AS netReceipts,
    COALESCE(p.tips,0) AS tips, s.averageBasket,
    IF(s.table_id IS NULL,0,c.costOfGoods) AS costOfGoods,
    ROUND(COALESCE(s.sales,0)-COALESCE(p.refunds,0)-IF(s.table_id IS NULL,0,c.costOfGoods),2) AS grossProfit,
    COALESCE(occ.occupancyMinutes,0) AS occupancyMinutes,
    ROUND(100 * COALESCE(occ.occupancyMinutes,0) / ?, 1) AS occupancyRate,
    occ.averageOccupationMinutes
    FROM cafe_tables t
    LEFT JOIN (SELECT table_id,COUNT(*) AS bookings,
      SUM(IF(status IN ('confirmee','terminee'),party_size,0)) AS guests FROM reservations
      WHERE starts_at>=? AND starts_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY table_id) b ON b.table_id=t.id
    LEFT JOIN (SELECT table_id,COUNT(*) AS orders FROM orders WHERE created_at>=?
      AND created_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY table_id) o ON o.table_id=t.id
    LEFT JOIN (SELECT ord.table_id,SUM(IF(r.kind='payment',r.amount,0)) AS receipts,
        SUM(IF(r.kind='refund',r.amount,0)) AS refunds,
        SUM(IF(r.kind='payment',r.tip,-r.tip)) AS tips
        FROM payment_records r JOIN orders ord ON ord.id=r.order_id WHERE r.created_at>=?
        AND r.created_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY ord.table_id) p ON p.table_id=t.id
    LEFT JOIN (SELECT table_id,ROUND(AVG(total),2) averageBasket, SUM(total) AS sales FROM settled GROUP BY table_id) s ON s.table_id=t.id
    LEFT JOIN (SELECT settled.table_id,
      IF(COUNT(*)<>COUNT(i.unit_cost), NULL, ROUND(SUM(i.quantity*i.unit_cost),2)) AS costOfGoods
      FROM settled LEFT JOIN order_items i ON i.order_id=settled.id GROUP BY settled.table_id) c ON c.table_id=t.id
    LEFT JOIN (SELECT table_id, SUM(duration_minutes) AS occupancyMinutes,
      ROUND(AVG(duration_minutes), 1) AS averageOccupationMinutes
      FROM table_occupancy_sessions WHERE ended_at>=? AND ended_at<DATE_ADD(?,INTERVAL 1 DAY)
      GROUP BY table_id) occ ON occ.table_id=t.id
    WHERE t.archived=0 OR b.bookings IS NOT NULL OR o.orders IS NOT NULL OR p.receipts IS NOT NULL
    ORDER BY t.table_number`, [from,to,from,to,openMinutes,from,to,from,to,from,to,from,to]);
}

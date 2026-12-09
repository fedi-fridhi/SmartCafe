import type { DataSource, EntityManager } from 'typeorm';
export function consumptionWindow(last:Date,now=Date.now(),hours=Number(process.env.CONSUMPTION_INTERVAL_HOURS??4),reminder=Number(process.env.CONSUMPTION_REMINDER_MINUTES??30)) {
 const duration=Number.isFinite(hours)&&hours>0&&hours<=24?hours*3600000:14400000;
 const advance=Number.isFinite(reminder)&&reminder>=0&&reminder*60000<duration?reminder*60000:Math.min(1800000,duration/2);
 const dueAt=new Date(last.getTime()+duration);
 return {dueAt:dueAt.toISOString(),state:now>=dueAt.getTime()?'expired' as const:now>=dueAt.getTime()-advance?'reminder' as const:'ok' as const};
}
// Only positive, actually served orders belonging to the current occupation.
const lastConsumption=`SELECT MAX(o.served_at) FROM orders o WHERE o.table_id=t.id AND o.occupancy_started_at=t.occupied_since AND o.status IN ('servie','payee') AND o.total>0 AND o.served_at IS NOT NULL AND EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.quantity>0 AND i.line_total>0)`;
export const consumptionSelect=`SELECT t.id AS tableId,t.table_number AS tableNumber,TIMESTAMPDIFF(MICROSECOND,'1970-01-01',t.occupied_since)/1000 AS occupation, TIMESTAMPDIFF(MICROSECOND,'1970-01-01',(${lastConsumption}))/1000 AS lastServed FROM cafe_tables t WHERE t.archived=0 AND t.status='occupee' AND t.occupied_since IS NOT NULL`;
export type ConsumptionRow={tableId:number;tableNumber:number;occupation:number|string;lastServed:number|string|null};
export function projectConsumption(row:ConsumptionRow,now=Date.now()){return row.lastServed?{tableId:row.tableId,tableNumber:row.tableNumber,...consumptionWindow(new Date(Number(row.lastServed)),now)}:null;}
export async function consumptionForOrder(db:DataSource|EntityManager,orderId:number){
 const rows:ConsumptionRow[]=await db.query(`${consumptionSelect} AND EXISTS (SELECT 1 FROM orders own WHERE own.id=? AND own.table_id=t.id AND own.occupancy_started_at=t.occupied_since AND own.status<>'annulee')`,[orderId]);
 return rows[0]?projectConsumption(rows[0]):null;
}

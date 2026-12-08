import PDFDocument from 'pdfkit';
import type { OrdersService } from './orders.service.js';

type Receipt = Awaited<ReturnType<OrdersService['getReceipt']>>;
export function receiptPdf(order: Receipt, payment: Receipt['payments'][number]) {
  const doc = new PDFDocument({size:'A5',margin:36, info:{Title:'Reçu SmartCafé '+payment.id}});
  const money = (amount:number) => amount.toFixed(2)+' DT';
  doc.roundedRect(36,38,28,18,4).fill('#614430').circle(67,46,5).lineWidth(2).stroke('#614430');
  doc.fontSize(22).fillColor('#432f21').text('SmartCafé',80,34).moveDown();
  doc.fontSize(13).text('Reçu SC-R-'+payment.id,36,84);
  doc.fontSize(10).text('Commande '+order.reference+' · Table '+order.tableNumber);
  doc.text(new Date(payment.createdAt).toLocaleString('fr-FR',{timeZone:'Africa/Tunis'})+' (Tunis)').moveDown();
  for (const line of order.items) doc.text(line.quantity+' × '+line.name+' · '+money(line.unitPrice)+' = '+money(line.total));
  doc.moveDown().text('Sous-total de la commande : '+money(order.total));
  doc.text('Remise : '+money(0)).text('Versement sur commande : '+money(payment.amount));
  doc.text('Pourboire : '+money(payment.tip));
  doc.fontSize(14).text('Total de ce paiement : '+money(payment.amount+payment.tip));
  doc.fontSize(10).text(payment.method === 'especes' ? 'Espèces (CASH)' : payment.method === 'carte_sandbox' ? 'Carte (historique)' : 'Carte — TPE sur place (CARD_TPE)');
  if (payment.tpeReference) doc.text('Réf. TPE : ' + payment.tpeReference);
  doc.end();
  return doc;
}

import PDFDocument from 'pdfkit';
import type { OrdersService } from './orders.service.js';
type Receipt = Awaited<ReturnType<OrdersService['getReceipt']>>;
const money=(amount:number)=>new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(amount).replace(/\u202f/g,' ')+' DT';
const date=(value:Date|string)=>new Date(value).toLocaleString('fr-FR',{timeZone:'Africa/Tunis',hour12:false});
export function receiptPdf(order:Receipt,payment:Receipt['payments'][number]){
 const doc=new PDFDocument({size:'A4',margin:42,bufferPages:true,info:{Title:'Reçu de paiement SC-R-'+payment.id}});
 const left=42,right=doc.page.width-42,width=right-left;const ink='#222222',brown='#493022';
 const text=(v:string,x:number,y:number,w:number,align:'left'|'right'='left')=>doc.text(v,x,y,{width:w,align,lineBreak:true});
 doc.save().translate(left,42).scale(.58);doc.roundedRect(0,0,64,64,15).fill('#342217');doc.lineWidth(4.5).lineCap('round').lineJoin('round').strokeColor('#e9b47e');doc.path('M15 22h29v16a13 13 0 0 1-13 13h-3a13 13 0 0 1-13-13V22Z').stroke();doc.path('M44 26h5a8 8 0 0 1 0 16h-5').stroke();doc.path('M23 11v5M32 10v6M41 11v5').stroke();doc.restore();
 doc.font('Helvetica-Bold').fontSize(24).fillColor(brown).text('SmartCafé',left+46,46,{width:200});doc.fontSize(15).fillColor(ink);text('REÇU DE PAIEMENT',right-230,46,230,'right');
 doc.font('Helvetica').fontSize(10);text('N° SC-R-'+payment.id,right-230,68,230,'right');
 let y=83;for(const value of [process.env.RECEIPT_BUSINESS_ADDRESS,process.env.RECEIPT_BUSINESS_PHONE,process.env.RECEIPT_TAX_ID?`Matricule fiscal : ${process.env.RECEIPT_TAX_ID}`:undefined])if(value){text(value,left,y,width);y=doc.y+3;}
 y=Math.max(y,110);doc.moveTo(left,y).lineTo(right,y).strokeColor('#c7bdb2').stroke();y+=15;
 for(const line of [`Commande : ${order.reference}     Table : ${order.tableNumber}`,`Date de paiement : ${date(payment.createdAt)}`,order.customerName?`Client : ${order.customerName}`:'',`Mode : ${payment.method==='especes'?'Espèces':payment.method==='carte_sandbox'?'Carte (historique)':'Carte - TPE sur place'}`,payment.recordedByName?`Encaissement : ${payment.recordedByName}`:'',payment.tpeReference?`Référence TPE : ${payment.tpeReference}`:''])if(line){doc.fontSize(10).fillColor(ink);text(line,left,y,width);y=doc.y+5;}
 const cols=[left,left+width*.51,left+width*.62,left+width*.81,right];
 function header(){doc.rect(left,y,width,26).fill('#eee9e3');doc.font('Helvetica-Bold').fontSize(10).fillColor(ink);['Désignation','Qté','Prix unitaire','Total'].forEach((v,i)=>text(v,cols[i]+5,y+8,cols[i+1]-cols[i]-10,i===0?'left':'right'));y+=26;doc.font('Helvetica').fontSize(10);}
 y+=9;header();
 for(const line of order.items){const h=Math.max(26,doc.heightOfString(line.name,{width:cols[1]-cols[0]-10})+14);if(y+h>doc.page.height-105){doc.addPage();y=42;header();}
  doc.fillColor(ink);[line.name,String(line.quantity),money(line.unitPrice),money(line.total)].forEach((v,i)=>text(v,cols[i]+5,y+7,cols[i+1]-cols[i]-10,i===0?'left':'right'));y+=h;doc.moveTo(left,y).lineTo(right,y).strokeColor('#ded9d3').stroke();}
 // Receipt represents this recorded installment, not an invented cash tender or tax.
 const prior=(order.payments??[]).filter(p=>p.id<=payment.id);const paid=prior.reduce((sum,p)=>sum+(p.kind==='refund'?-1:1)*Math.round(Number(p.amount)*100),0)/100;
 const cumulative=prior.length?paid:Number(payment.amount);const remaining=Math.max(0,Math.round((Number(order.total)-cumulative)*100)/100);
 if(y+240>doc.page.height-70){doc.addPage();y=42;}y+=18;
 function amount(label:string,value:number,bold=false){doc.font(bold?'Helvetica-Bold':'Helvetica').fontSize(bold?13:10).fillColor(ink);text(label,left,y,width*.62);text(money(value),left+width*.62,y,width*.38,'right');y+=bold?24:19;}
 amount('Total de la commande hors pourboire',Number(order.total));amount('Versement sur commande',Number(payment.amount));amount('Pourboire de ce paiement',Number(payment.tip));amount('TOTAL ENCAISSÉ',Number(payment.amount)+Number(payment.tip),true);if(payment.cashReceived!=null){amount('Espèces remises',payment.cashReceived);amount('Monnaie rendue',payment.cashChange??0);}amount('Solde après ce versement',remaining);
 doc.font('Helvetica').fontSize(10).fillColor(ink);text(remaining>0?'Paiement partiel enregistré.':'Commande réglée à la date de ce paiement.',left,y,width);y=doc.y+12;
 text('Reçu de paiement sur place. Aucun paiement bancaire initié par SmartCafé.',left,y,width);
 const pages=doc.bufferedPageRange();for(let i=0;i<pages.count;i++){doc.switchToPage(pages.start+i);doc.font('Helvetica').fontSize(9).fillColor('#555555').text(`SC-R-${payment.id}  |  Page ${i+1}/${pages.count}`,left,doc.page.height-58,{width,align:'center',lineBreak:false});}
 doc.end();return doc;
}

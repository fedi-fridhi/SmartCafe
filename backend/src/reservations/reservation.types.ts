import type { ReservationStatus } from './reservation.entity.js';

export interface ReservationProfile {
  id: number;
  reference: string;
  visitorName: string;
  email: string;
  phone: string;
  startsAt: Date;
  durationMinutes: number;
  partySize: number;
  tableId: number;
  status: ReservationStatus;
  clientId: number | null;
  createdAt: Date;
}

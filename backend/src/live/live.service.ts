import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

// Signaux de modification sans données personnelles ; chaque écran relit son API autorisée.
@Injectable()
export class LiveService {
  private readonly changes = new Subject<{ data: { changed: true } }>();
  readonly events = this.changes.asObservable();
  changed() { this.changes.next({ data: { changed: true } }); }
}

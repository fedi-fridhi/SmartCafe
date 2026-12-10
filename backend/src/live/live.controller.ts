import { Controller, Sse } from '@nestjs/common';
import { interval, map, merge } from 'rxjs';
import { LiveService } from './live.service.js';

@Controller('live')
export class LiveController {
  constructor(private readonly live: LiveService) {}
  @Sse('events')
  stream() {
    // Heartbeat pour empêcher les proxies de fermer le flux inactif.
    return merge(this.live.events, interval(25000).pipe(map(() => ({ data: { heartbeat: true } }))));
  }
}

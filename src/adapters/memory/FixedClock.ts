import type { Clock } from '../../domain/ports';

export class FixedClock implements Clock {
  private current: Date;

  constructor(initialIso: string) {
    this.current = new Date(initialIso);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export const VERSION = '0.1.0';

export interface ClipLedgerCore {
  readonly version: string;
}

export function createCore(): ClipLedgerCore {
  return { version: VERSION };
}

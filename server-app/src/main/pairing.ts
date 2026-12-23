// MIT License © 2026 Binary Dice Games
/**
 * @file Which phone may control the computer (spec/01_core_features/DESIGN.md section 6.1). The
 * phone's peer id is a random key only that phone and this app know, so the allowed one is
 * recognised when it comes back.
 */

export interface Phone {
  id: string;
  name: string;
}

export class Pairing {
  /** The allowed phone, connected or not. */
  allowed: (Phone & { connected: boolean }) | null = null;
  /** The phone the person is asked about. */
  asking: (Phone & { code: string }) | null = null;

  /** A phone joined the room: what to do with it. */
  joined(phone: Phone, code: string): 'resume' | 'ask' | 'refuse' {
    if (this.allowed?.id === phone.id) {
      this.allowed.connected = true;
      return 'resume';
    }
    if (this.allowed?.connected || (this.asking && this.asking.id !== phone.id)) {
      return 'refuse';
    }
    this.asking = { ...phone, code };
    return 'ask';
  }

  /** A phone left the room, or lost its connection. */
  left(id: string): void {
    if (this.allowed?.id === id) {
      this.allowed.connected = false;
    }
    if (this.asking?.id === id) {
      this.asking = null;
    }
  }

  /** The person's answer. The phone it was about, or null when it is gone. */
  answer(allow: boolean): Phone | null {
    const phone = this.asking;
    this.asking = null;
    if (phone && allow) {
      this.allowed = { id: phone.id, name: phone.name, connected: true };
    }
    return phone;
  }

  /** Whether messages of `id` count. */
  accepts(id: string): boolean {
    return this.allowed?.id === id && this.allowed.connected;
  }

  /** Forgets every phone. */
  reset(): void {
    this.allowed = null;
    this.asking = null;
  }
}

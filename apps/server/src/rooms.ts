// In-memory rooms. A room lives only while a session is going on and is
// forgotten a few minutes after both phones leave: nothing is written to disk.

import { randomBytes, randomInt } from 'node:crypto';
import type { Envelope, Role, SessionEvent } from '@pictoconnect/core';

export interface Peer {
  peerId: string;
  role: Role;
  send: ((msg: string) => void) | null;
  leftAt: number | null;
}

export interface Room {
  code: string;
  peers: Peer[];
  log: Envelope[];
  seq: number;
  emptySince: number | null;
}

export interface RoomsOptions {
  /** Forget a room this long after the last phone left. */
  idleMs?: number;
  /** A disconnected slot can be taken by a new phone after this long. */
  takeoverMs?: number;
  maxLog?: number;
  now?: () => number;
}

export type JoinResult = { ok: true; room: Room; peer: Peer } | { ok: false; code: 'no_room' | 'room_full' };

export class Rooms {
  private readonly rooms = new Map<string, Room>();
  private readonly idleMs: number;
  private readonly takeoverMs: number;
  private readonly maxLog: number;
  private readonly now: () => number;

  constructor(opts: RoomsOptions = {}) {
    this.idleMs = opts.idleMs ?? 10 * 60_000;
    this.takeoverMs = opts.takeoverMs ?? 30_000;
    this.maxLog = opts.maxLog ?? 5000;
    this.now = opts.now ?? Date.now;
  }

  get size() {
    return this.rooms.size;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  create(send: Peer['send']): { room: Room; peer: Peer } {
    let code: string;
    do code = String(randomInt(0, 10_000)).padStart(4, '0');
    while (this.rooms.has(code));
    const peer: Peer = { peerId: newPeerId(), role: 'tutor', send, leftAt: null };
    const room: Room = { code, peers: [peer], log: [], seq: 0, emptySince: null };
    this.rooms.set(code, room);
    return { room, peer };
  }

  join(code: string, role: Role, send: Peer['send'], peerId?: string): JoinResult {
    const room = this.rooms.get(code);
    if (!room) return { ok: false, code: 'no_room' };
    const now = this.now();

    const own = peerId ? room.peers.find((p) => p.peerId === peerId && p.role === role) : undefined;
    if (own) {
      own.send = send;
      own.leftAt = null;
      room.emptySince = null;
      return { ok: true, room, peer: own };
    }

    const slot = room.peers.find((p) => p.role === role);
    if (slot) {
      const stale = !slot.send && slot.leftAt !== null && now - slot.leftAt >= this.takeoverMs;
      if (!stale) return { ok: false, code: 'room_full' };
      room.peers = room.peers.filter((p) => p !== slot);
    }
    const peer: Peer = { peerId: newPeerId(), role, send, leftAt: null };
    room.peers.push(peer);
    room.emptySince = null;
    return { ok: true, room, peer };
  }

  leave(room: Room, peer: Peer) {
    peer.send = null;
    peer.leftAt = this.now();
    if (room.peers.every((p) => !p.send)) room.emptySince = this.now();
  }

  /** Stamps, stores and broadcasts one event to every connected phone in the room. */
  publish(room: Room, from: Role, event: SessionEvent): Envelope {
    const env: Envelope = { seq: ++room.seq, from, at: this.now(), event };
    room.log.push(env);
    if (room.log.length > this.maxLog) room.log.splice(0, room.log.length - this.maxLog);
    const msg = JSON.stringify({ t: 'event', env });
    for (const p of room.peers) p.send?.(msg);
    return env;
  }

  presence(room: Room): Role[] {
    return room.peers.filter((p) => p.send).map((p) => p.role);
  }

  broadcastPresence(room: Room) {
    const msg = JSON.stringify({ t: 'peers', peers: this.presence(room) });
    for (const p of room.peers) p.send?.(msg);
  }

  /** True while a tutor phone is connected; the AI proxy only serves live sessions. */
  isLive(code: string): boolean {
    return !!this.rooms.get(code)?.peers.some((p) => p.role === 'tutor' && p.send);
  }

  sweep() {
    const now = this.now();
    for (const [code, room] of this.rooms) {
      if (room.emptySince !== null && now - room.emptySince >= this.idleMs) this.rooms.delete(code);
    }
  }
}

function newPeerId(): string {
  return randomBytes(12).toString('base64url');
}

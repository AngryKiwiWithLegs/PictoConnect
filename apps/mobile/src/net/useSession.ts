import { useCallback, useEffect, useRef, useState } from 'react';
import {
  emptySession,
  PROTOCOL_VERSION,
  reduceSession,
  type Envelope,
  type Role,
  type ServerMessage,
  type SessionEvent,
  type SessionState,
} from '@pictoconnect/core';
import { socketUrl } from '../config';

export type Target = { mode: 'create' } | { mode: 'join'; room: string } | { mode: 'local' };

export type Status = 'connecting' | 'open' | 'reconnecting' | 'failed' | 'local';

export type ConnError = Extract<ServerMessage, { t: 'error' }>['code'] | 'unreachable';

export interface Connection {
  status: Status;
  error: ConnError | null;
  room: string | null;
  peers: Role[];
  session: SessionState;
  /** Applies the event here at once and sends it to the other phone. */
  send: (event: SessionEvent) => void;
}

/** Called once per new event, with the state before and after it. */
export type OnEnvelope = (before: SessionState, env: Envelope, after: SessionState) => void;

const BACKOFF = [500, 1000, 2000, 4000, 8000];

/**
 * One session with the relay. Events sent while the socket is down wait in an
 * outbox and go out after the phone rejoins with its peerId; the relay then
 * replays everything it has, and duplicates are ignored by id.
 */
export function useSession(target: Target, role: Role, onEnvelope?: OnEnvelope): Connection {
  const [, rerender] = useState(0);
  const sessionRef = useRef<SessionState>(emptySession());
  const [status, setStatus] = useState<Status>(target.mode === 'local' ? 'local' : 'connecting');
  const [error, setError] = useState<Connection['error']>(null);
  const [room, setRoom] = useState<string | null>(target.mode === 'join' ? target.room : null);
  const [peers, setPeers] = useState<Role[]>(target.mode === 'local' ? [role] : []);

  const wsRef = useRef<WebSocket | null>(null);
  const joinedRef = useRef(false);
  const outbox = useRef<SessionEvent[]>([]);
  const onEnvelopeRef = useRef(onEnvelope);
  onEnvelopeRef.current = onEnvelope;

  const apply = useCallback((env: Envelope) => {
    const before = sessionRef.current;
    const isNew = !before.seen.has(env.event.id);
    const after = reduceSession(before, env);
    if (after === before) return;
    sessionRef.current = after;
    if (isNew) onEnvelopeRef.current?.(before, env, after);
    rerender((n) => n + 1);
  }, []);

  useEffect(() => {
    if (target.mode === 'local') return;
    let stopped = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let roomCode = target.mode === 'join' ? target.room : null;
    let peerId: string | undefined;
    let everJoined = false;

    const connect = () => {
      const ws = new WebSocket(socketUrl());
      wsRef.current = ws;
      joinedRef.current = false;

      ws.onopen = () => {
        const hello = roomCode
          ? { t: 'join', v: PROTOCOL_VERSION, room: roomCode, role, peerId }
          : { t: 'create', v: PROTOCOL_VERSION };
        ws.send(JSON.stringify(hello));
      };

      ws.onmessage = (e) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(e.data));
        } catch {
          return;
        }
        switch (msg.t) {
          case 'joined': {
            attempt = 0;
            everJoined = true;
            roomCode = msg.room;
            peerId = msg.peerId;
            joinedRef.current = true;
            setRoom(msg.room);
            setPeers(msg.peers);
            setStatus('open');
            setError(null);
            for (const env of msg.log) apply(env);
            for (const event of outbox.current.splice(0)) ws.send(JSON.stringify({ t: 'event', event }));
            break;
          }
          case 'event':
            apply(msg.env);
            break;
          case 'peers':
            setPeers(msg.peers);
            break;
          case 'error':
            if (!joinedRef.current) {
              // Wrong code, full room or old app: retrying will not help.
              stopped = true;
              setError(msg.code);
              setStatus('failed');
              ws.close();
            }
            break;
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        joinedRef.current = false;
        if (stopped) return;
        if (!everJoined && attempt >= 2) {
          // Never reached the relay at all.
          setError('unreachable');
          setStatus('failed');
          return;
        }
        setStatus('reconnecting');
        retry = setTimeout(connect, BACKOFF[Math.min(attempt++, BACKOFF.length - 1)]);
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      wsRef.current?.close();
      wsRef.current = null;
    };
    // The target is fixed for the lifetime of one session screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useCallback(
    (event: SessionEvent) => {
      apply({ seq: sessionRef.current.lastSeq, from: role, at: Date.now(), event });
      if (target.mode === 'local') return;
      const ws = wsRef.current;
      if (ws && joinedRef.current && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'event', event }));
      else outbox.current.push(event);
    },
    [apply, role, target.mode],
  );

  return { status, error, room, peers, session: sessionRef.current, send };
}

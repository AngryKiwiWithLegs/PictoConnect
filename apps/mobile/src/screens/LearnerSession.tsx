import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  applySignal,
  cardFor,
  englishLevel,
  lexiconSnapshot,
  newId,
  signalsFor,
  type Card,
  type Lexicon,
} from '@briladder/core';
import { buzz } from '../feedback';
import { useSession, type OnEnvelope } from '../net/useSession';
import { color as c } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';
import { SessionView } from './SessionView';

interface Props {
  room: string;
  lexicon: Lexicon;
  onLexicon: (lexicon: Lexicon) => void;
  onCard: (card: Card) => void;
  onCardGone: (cardId: string) => void;
  onExit: () => void;
}

export function LearnerSession({ room, lexicon, onLexicon, onCard, onCardGone, onExit }: Props) {
  const sessionId = useRef(newId('s')).current;
  const lexRef = useRef(lexicon);

  // Everything learned in the session is written to this phone only.
  const onEnvelope: OnEnvelope = (before, env, after) => {
    const signals = signalsFor(before, env);
    if (signals.length) {
      lexRef.current = signals.reduce((lex, s) => applySignal(lex, s), lexRef.current);
      onLexicon(lexRef.current);
    }
    const e = env.event;
    if (e.type === 'frame' || e.type === 'swap') {
      const utteranceId = e.frame.utteranceId;
      const card = cardFor(after, utteranceId, sessionId, Date.now());
      // If the AI takes a picture back (it would teach a wrong meaning), its card goes too.
      if (card) onCard(card);
      else onCardGone(`${sessionId}:${utteranceId}`);
      if (env.from === 'tutor') buzz('tap');
    }
  };

  const conn = useSession({ mode: 'join', room }, 'learner', onEnvelope);

  // On joining, the tutor's phone gets word states only (unseen / learning / mastered).
  const sent = useRef(false);
  useEffect(() => {
    if (conn.status === 'open' && !sent.current) {
      sent.current = true;
      conn.send({ type: 'lexicon', id: newId(), states: lexiconSnapshot(lexRef.current) });
    }
  }, [conn.status, conn]);

  if (conn.status === 'failed') {
    return (
      <SafeAreaView style={styles.failed}>
        <View style={styles.failedBody}>
          <Icon name={conn.error === 'unreachable' ? 'offline' : 'no'} size={96} color={conn.error === 'unreachable' ? c.muted : c.no} />
        </View>
        <IconButton icon="back" label="back" onPress={onExit} size={64} style={styles.back} testID="join-failed-back" />
      </SafeAreaView>
    );
  }

  return <SessionView role="learner" conn={conn} level={englishLevel(lexicon)} onExit={onExit} />;
}

const styles = StyleSheet.create({
  failed: { flex: 1, backgroundColor: c.bg },
  failedBody: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  back: { alignSelf: 'center', marginBottom: 32 },
});

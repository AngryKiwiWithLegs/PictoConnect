import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import type { Card, Lexicon, Role } from '@briladder/core';
import { Cards } from './screens/Cards';
import { HelpCard } from './screens/HelpCard';
import { LearnerHome, RoleSelect, TutorHome } from './screens/Homes';
import { Join } from './screens/Join';
import { LearnerSession } from './screens/LearnerSession';
import { TutorSession } from './screens/TutorSession';
import { loadCards, loadLexicon, loadRole, saveCards, saveLexicon, saveRole } from './storage';
import { color as c } from './theme';

// Navigation is a small state machine on purpose: the session screen appears
// because a connection happened, not because someone found a menu item.
type Screen =
  | { name: 'home' }
  | { name: 'tutor'; mode: 'create' | 'local' }
  | { name: 'join' }
  | { name: 'learner'; room: string }
  | { name: 'say' }
  | { name: 'cards' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [lexicon, setLexicon] = useState<Lexicon>({});
  const [cards, setCards] = useState<Card[]>([]);
  const cardsRef = useRef<Card[]>([]);

  useEffect(() => {
    void Promise.all([loadRole(), loadLexicon(), loadCards()]).then(([r, lex, saved]) => {
      setRole(r);
      setLexicon(lex);
      cardsRef.current = saved;
      setCards(saved);
      setReady(true);
    });
  }, []);

  const pickRole = (r: Role | null) => {
    setRole(r);
    void saveRole(r);
    setScreen({ name: 'home' });
  };

  const updateLexicon = useCallback((lex: Lexicon) => {
    setLexicon(lex);
    void saveLexicon(lex);
  }, []);

  const addCard = useCallback((card: Card) => {
    // A swapped picture replaces the card for the same sentence.
    const next = [...cardsRef.current.filter((k) => k.id !== card.id), card];
    cardsRef.current = next;
    setCards(next);
    void saveCards(next);
  }, []);

  const removeCard = useCallback((id: string) => {
    if (!cardsRef.current.some((k) => k.id === id)) return;
    const next = cardsRef.current.filter((k) => k.id !== id);
    cardsRef.current = next;
    setCards(next);
    void saveCards(next);
  }, []);

  const home = () => setScreen({ name: 'home' });

  let body;
  if (!ready) {
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.muted} />
      </View>
    );
  } else if (!role) {
    body = <RoleSelect onPick={pickRole} />;
  } else if (screen.name === 'tutor') {
    body = <TutorSession target={{ mode: screen.mode }} onExit={home} />;
  } else if (screen.name === 'join') {
    body = <Join onBack={home} onJoin={(room) => setScreen({ name: 'learner', room })} />;
  } else if (screen.name === 'learner') {
    body = <LearnerSession room={screen.room} lexicon={lexicon} onLexicon={updateLexicon} onCard={addCard} onCardGone={removeCard} onExit={home} />;
  } else if (screen.name === 'say') {
    body = <HelpCard onBack={home} />;
  } else if (screen.name === 'cards') {
    body = <Cards cards={cards} onBack={home} />;
  } else if (role === 'tutor') {
    body = (
      <TutorHome
        onStart={() => setScreen({ name: 'tutor', mode: 'create' })}
        onLocal={() => setScreen({ name: 'tutor', mode: 'local' })}
        onSwitch={() => pickRole('learner')}
      />
    );
  } else {
    body = (
      <LearnerHome
        cards={cards.length}
        onJoin={() => setScreen({ name: 'join' })}
        onSay={() => setScreen({ name: 'say' })}
        onCards={() => setScreen({ name: 'cards' })}
        onSwitch={() => pickRole('tutor')}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {body}
    </SafeAreaProvider>
  );
}

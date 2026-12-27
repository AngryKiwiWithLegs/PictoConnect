import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { setAudioModeAsync } from 'expo-audio';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { nextPracticeItem, nextReorderCard, type Card, type Lexicon } from '@pictoconnect/core';
import { hasServer } from './config';
import { index } from './content';
import { Cards } from './screens/Cards';
import { ConsentGate } from './screens/ConsentGate';
import { Home } from './screens/Homes';
import { Misses } from './screens/Misses';
import { MyData } from './screens/MyData';
import { OnboardingDemo } from './screens/OnboardingDemo';
import { Practice } from './screens/Practice';
import { SayBoard } from './screens/SayBoard';
import { Session } from './screens/Session';
import { WordBank } from './screens/WordBank';
import {
  loadCards,
  loadCloudConsent,
  loadLexicon,
  loadSeenDemo,
  saveCards,
  saveCloudConsent,
  saveLexicon,
  saveSeenDemo,
} from './storage';
import { color as c } from './theme';

// One phone, used by two people together. There is no pairing and no role to
// pick: "start" opens the lesson screen, which carries both sides of it.
type Screen =
  | { name: 'home' }
  | { name: 'session' }
  | { name: 'say' }
  | { name: 'cards' }
  | { name: 'practice' }
  | { name: 'sentences' }
  | { name: 'misses' }
  | { name: 'mydata' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [cloudConsent, setCloudConsent] = useState<boolean | null>(null);
  const [seenDemo, setSeenDemo] = useState<boolean | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [lexicon, setLexicon] = useState<Lexicon>({});
  const [cards, setCards] = useState<Card[]>([]);
  const cardsRef = useRef<Card[]>([]);
  useEffect(() => {
    void Promise.all([loadLexicon(), loadCards(), loadCloudConsent(), loadSeenDemo()]).then(([lex, saved, consent, demo]) => {
      setLexicon(lex);
      cardsRef.current = saved;
      setCards(saved);
      setCloudConsent(consent);
      setSeenDemo(demo);
      setReady(true);
    });
  }, []);

  const chooseCloudConsent = (granted: boolean) => {
    setCloudConsent(granted);
    void saveCloudConsent(granted);
  };
  // Set once, as early as possible: the mic recorder prepares itself on
  // mount, which throws if the audio session doesn't allow recording yet.
  // Doing this here (well before anyone reaches the lesson) avoids that race.
  useEffect(() => {
    void setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }).catch((err) =>
      console.warn('could not configure the audio session', err),
    );
  }, []);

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

  // Android's back button goes one screen back. A lesson handles it itself, to save its summary first.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen.name === 'home' || screen.name === 'session') return false;
      setScreen(screen.name === 'practice' || screen.name === 'sentences' ? { name: 'cards' } : { name: 'home' });
      return true;
    });
    return () => sub.remove();
  }, [screen.name]);

  let body;
  if (!ready) {
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.muted} />
      </View>
    );
  } else if (cloudConsent === null && hasServer()) {
    body = <ConsentGate onChoice={chooseCloudConsent} />;
  } else if (!seenDemo) {
    body = (
      <OnboardingDemo
        onDone={() => {
          setSeenDemo(true);
          void saveSeenDemo();
        }}
      />
    );
  } else if (screen.name === 'session') {
    body = <Session online={hasServer() && cloudConsent === true} lexicon={lexicon} onLexicon={updateLexicon} onCard={addCard} onCardGone={removeCard} onExit={home} />;
  } else if (screen.name === 'say') {
    body = <SayBoard onBack={home} />;
  } else if (screen.name === 'cards') {
    // User feedback: opening your own word bank used to drop you straight into a
    // two-option quiz. A word bank is a reference, not a test — especially
    // for someone who cannot yet read the question. So this opens the plain
    // list of words-with-pictures, and practice is a button on it.
    body = <WordBank lexicon={lexicon} onBack={home} onPractice={() => setScreen({ name: 'practice' })} />;
  } else if (screen.name === 'practice') {
    const hasTask = !!nextPracticeItem(lexicon, index, Date.now()) || !!nextReorderCard(cards, lexicon, index);
    body = hasTask ? (
      <Practice
        lexicon={lexicon}
        cards={cards}
        onLexicon={updateLexicon}
        onBack={() => setScreen({ name: 'cards' })}
        onCards={() => setScreen({ name: 'sentences' })}
      />
    ) : (
      <Cards cards={cards} onCard={addCard} onBack={() => setScreen({ name: 'cards' })} />
    );
  } else if (screen.name === 'sentences') {
    body = <Cards cards={cards} onCard={addCard} onBack={() => setScreen({ name: 'cards' })} />;
  } else if (screen.name === 'misses') {
    body = <Misses onBack={home} />;
  } else if (screen.name === 'mydata') {
    body = (
      <MyData
        lexicon={lexicon}
        onBack={home}
        cloudConsent={!!cloudConsent}
        onCloudConsent={chooseCloudConsent}
        onDeleted={() => {
          cardsRef.current = [];
          setCards([]);
          setLexicon({});
          home();
        }}
      />
    );
  } else {
    body = (
      <Home
        words={Object.values(lexicon).filter((it) => it.state !== 'unseen' || it.seen > 0).length}
        onStart={() => setScreen({ name: 'session' })}
        onSay={() => setScreen({ name: 'say' })}
        onCards={() => setScreen({ name: 'cards' })}
        onMisses={() => setScreen({ name: 'misses' })}
        onMyData={() => setScreen({ name: 'mydata' })}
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

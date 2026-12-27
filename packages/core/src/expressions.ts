// Expressions that mean something other than their words.
//
// Looking up one word at a time turns "I'm running late" into a runner and
// "Can you give me a hand?" into a hand. The AI judge can catch these, but the
// offline app has no AI, so the common ones are listed here and matched before
// any single word is looked up.
//
// An expression either has its own honest picture ("turn right" -> an arrow) or
// has none, in which case its words are kept away from the picture index and
// the rest of the sentence decides: "I'm running late for the bus" -> a bus.

import type { Token } from './text';
import { lemmaCandidates } from './text';

export interface Expression {
  /**
   * Words in dictionary form. "*" stands for one to three words in between; a
   * final "$" means no other word may follow ("I have a cold", but not "I have
   * a cold drink").
   */
  pattern: string[];
  /** How the expression is stored in the learner's word list. */
  lemma: string;
  /** Asset id, or null when no picture honestly shows the meaning. */
  picture: string | null;
}

const row = (picture: string | null, ...patterns: string[]): Expression[] =>
  patterns.map((p) => ({ pattern: p.split(' '), lemma: p.replace(/ [*$]/g, ''), picture }));

export const EXPRESSIONS: readonly Expression[] = [
  // Directions
  ...row('icons-right-arrow', 'turn right', 'go right', 'on the right', 'on your right', 'to the right'),
  ...row('icons-left-arrow', 'turn left', 'go left', 'on the left', 'on your left', 'to the left'),
  ...row('icons-up-arrow', 'go straight', 'keep straight', 'walk straight', 'straight ahead'),
  ...row(null, 'go right now', 'go right ahead', 'traffic light', 'at the light', 'red light', 'green light'),
  ...row('bus-stop', 'next stop', 'last stop', 'my stop', 'your stop'),
  // Greetings and time of day
  ...row('waving-hand', 'good morning', 'good afternoon', 'good evening', 'see you later', 'see you soon', 'see you tomorrow', 'see you next', 'see you $', 'take care $'),
  ...row('ngsl-night-with-stars', 'good night'),
  // Everyday phrases whose picture is not the picture of their words
  ...row('person-in-bed', 'lie down', 'go to bed', 'go to sleep', 'take a rest', 'take a break', 'have a break', 'need a break'),
  ...row('ngsl-seat', 'sit down', 'have a seat', 'take a seat'),
  ...row('man-standing', 'stand up', 'get up'),
  ...row('ngsl-alarm-clock', 'wake up'),
  ...row('television', 'watch tv', 'watch television'),
  ...row('face-with-thermometer', 'have a cold $', 'get a cold $', 'catch a cold $', 'have the flu'),
  ...row('ngsl-warning', 'watch out', 'look out'),
  ...row('mobile-phone', 'phone number', 'telephone number'),
  ...row('telephone-receiver', 'give * a call', 'call * back'),
  ...row('writing-hand', 'fill out', 'fill in', 'fill * out', 'fill * in', 'write down', 'write * down'),
  ...row(
    'automobile',
    'pick me up', 'pick you up', 'pick him up', 'pick her up', 'pick us up', 'pick them up',
    'drop me off', 'drop you off', 'drop him off', 'drop her off', 'drop us off', 'drop them off',
    'give * a ride', 'give * a lift', 'need a ride $', 'want a ride $', 'have a ride $', 'park the car', 'park your car', 'park my car',
  ),
  ...row('ambulance', 'heart attack'),
  // "watch" is nearly always the verb; these are the times it is the thing.
  ...row('ngsl-watch', 'a watch $', 'my watch $', 'your watch $', 'his watch $', 'her watch $', 'new watch $'),
  // "hurt" is drawn as a bandaged head. Next to a body part the library cannot
  // draw, that picture would ask about the wrong part, so nothing is shown.
  ...row(
    null,
    ...['back', 'stomach', 'belly', 'throat', 'neck', 'knee', 'shoulder', 'skin', 'hip', 'elbow', 'wrist', 'ankle', 'toe', 'side'].flatMap(
      (part) => [`${part} hurt`, `${part} still hurt`, `pain in * ${part}`, `hurt * ${part}`],
    ),
    'back pain', 'neck pain', 'stomach pain', 'stomach ache', 'sore throat',
  ),
  // No honest picture
  ...row(
    null,
    'run late', 'run out', 'run into', 'give * a hand', 'give * a break', 'give up', 'hand in', 'hand out', 'on the other hand',
    'take your time', 'take * time', 'time off', 'on time', 'in time', 'no time', 'have a good time', 'have a good day', 'have a nice day',
    'last time', 'next time', 'first time', 'every time', 'one more time', 'at the same time',
    'every day', 'all day', 'one day', 'day off', 'the other day',
    'good job', 'nice job', 'great job', 'good work', 'great work', 'do not worry', "don't worry", 'watch your step', 'watch your head', 'good luck', 'good idea', 'good at', 'that is right', "that's right", 'you are right', "you're right", 'all right',
    'right now', 'right away', 'right here', 'right there', 'be right back', 'right back',
    'piece of cake', 'break a leg', 'break down', 'all ear', 'feel blue', 'under the weather', 'keep an eye', 'keep in touch',
    'call it a day', 'hang on', 'hold on', 'never mind', 'cut it out', 'cool down', 'calm down', 'look for', 'look forward', 'look after', 'look like',
    'you look', 'he look', 'she look', 'they look', 'be fired', 'get fired', 'are fired', 'is fired', 'was fired',
    'look good', 'look nice', 'look great', 'sound good', 'sound great', 'feel like', 'would like', 'would * like', "i'd like", "you'd like", "we'd like", "he'd like", "she'd like",
    'like this', 'like that', 'work out', 'work on', 'not work', "doesn't work", "isn't working", 'not working', 'make sense', 'make sure', 'see you now', 'take care of',
    'i see', 'let me see', 'let me think', 'second floor', 'cash register', 'date of birth', 'fall in love',
    'show up', 'turn into', 'find out', 'come on', 'back up', 'pick up', 'pick * up', 'drop off', 'in a minute', 'just a minute', 'wait a minute', 'free time',
    'over the moon', 'spill the bean', 'hit the road', 'cost an arm and a leg', 'cold feet', 'pull * leg', 'rain check', 'the big apple',
  ),
];

const LONGEST_GAP = 3;

/** Index of expressions by their first word, longest first. */
const byFirst = new Map<string, Expression[]>();
for (const e of [...EXPRESSIONS].sort((a, b) => b.pattern.length - a.pattern.length)) {
  const list = byFirst.get(e.pattern[0]!) ?? [];
  list.push(e);
  byFirst.set(e.pattern[0]!, list);
}

const forms = (t: Token): string[] => [t.lower, t.base, ...lemmaCandidates(t.base)];

function matchFrom(tokens: Token[], at: number, pattern: string[], p: number, used: number[]): number[] | null {
  if (p === pattern.length) return used;
  if (pattern[p] === '*') {
    for (let gap = 1; gap <= LONGEST_GAP; gap++) {
      if (!tokens[at + gap - 1]?.isWord) return null;
      const rest = matchFrom(tokens, at + gap, pattern, p + 1, used);
      if (rest) return rest;
    }
    return null;
  }
  const tok = tokens[at];
  if (pattern[p] === '$') return tok?.isWord ? null : used;
  if (!tok?.isWord || !forms(tok).includes(pattern[p]!)) return null;
  return matchFrom(tokens, at + 1, pattern, p + 1, [...used, at]);
}

/** The longest expression starting at this token, and which tokens it uses. */
export function expressionAt(tokens: Token[], at: number): { expression: Expression; tokens: number[] } | null {
  const tok = tokens[at];
  if (!tok?.isWord) return null;
  const tried = new Set<Expression>();
  for (const form of forms(tok)) {
    for (const expression of byFirst.get(form) ?? []) {
      if (tried.has(expression)) continue;
      tried.add(expression);
      const used = matchFrom(tokens, at, expression.pattern, 0, []);
      if (used) return { expression, tokens: used };
    }
  }
  return null;
}

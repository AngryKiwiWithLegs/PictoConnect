// Stand-in for an OpenAI-compatible provider: answers the judge prompt the way a good model should.
// Lets the e2e test exercise the AI layer with no key and no cost.
import { createServer } from 'node:http';
createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const { messages } = JSON.parse(body);
    const input = JSON.parse(messages.at(-1).content);
    let out;
    if (/running late|give me a hand|take your time/i.test(input.sentence)) {
      out = { image_id: null, highlight_words: [], dim_words: [], circle_targets: [], confidence: 0.8, fallback: 'no_match' };
    } else {
      const c = input.candidates[0];
      const words = input.sentence.toLowerCase().match(/[a-z]+/g) ?? [];
      out = { image_id: c?.id ?? null, highlight_words: c ? c.words.filter((w) => words.includes(w)).slice(0, 1) : [], dim_words: [], circle_targets: c ? c.objects.slice(0, 1) : [], confidence: 0.9, fallback: c ? 'none' : 'no_match' };
    }
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '```json\n' + JSON.stringify(out) + '\n```' } }] }));
    }, 400);
  });
}).listen(9911, () => console.log('mock llm on 9911'));

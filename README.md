# DET Practice Coach (unofficial)

Timed practice for the Duolingo English Test's two word-completion tasks. Open `index.html` in a browser; no install.

## Format (official DET Question Guide 2026, checked 2026-12-29)

| | Fill in the Blanks | Read and Complete |
| :--- | :--- | :--- |
| Unit | one sentence, one word | one paragraph, many words |
| Time | 20 seconds | 3 minutes |
| Per test | 6-9 | 3-6 |
| Scoring | right or wrong, exact spelling | each word scored separately |

The second half of each word is missing. In a paragraph, the title, first and last sentences are complete, blanks are never adjacent, and there are no proper nouns or acronyms.
Source: https://englishtest-static.duolingo.com/media/resources/Questions%20Guide%202026.pdf

## Live questions

`live.js` builds every run from Wikipedia lead sections and picks blank words by frequency rank
(hermitdave/FrequencyWords, from subtitles). Level 1-4 moves with your scores, and missed words return in new sentences.
Meanings come from dictionaryapi.dev. Needs internet. Only the exact source word is accepted.

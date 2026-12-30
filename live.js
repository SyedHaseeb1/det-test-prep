// Builds fresh questions at run time: text from Wikipedia, difficulty from word-frequency rank.
const Live = (() => {
  const WIKI = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*';
  const FREQ = 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt';
  const TOPICS = ['education policy', 'scientific method', 'emerging technology', 'business strategy', 'economic theory',
    'environmental degradation', 'cognitive psychology', 'public health', 'industrial revolution', 'social inequality',
    'urban life', 'academic research', 'climate adaptation', 'behavioural economics', 'philosophy of science',
    'globalization', 'linguistics', 'governance', 'archaeology', 'neuroscience', 'sustainability', 'ethics', 'trade', 'innovation'];
  // Rank bands: a higher rank means a rarer word.
  const BANDS = [[2500, 9000], [4000, 16000], [6000, 26000], [9000, 40000]];
  let ranks = null;

  const rand = n => Math.floor(Math.random() * n);
  const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);

  async function get(url, type = 'json') {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
    return r[type]();
  }

  async function loadRanks() {
    if (ranks) return;
    const txt = await get(FREQ, 'text');
    ranks = new Map(txt.split('\n').map((line, i) => [line.split(' ')[0], i + 1]));
  }

  // Lead sections of up to 20 articles matching a search.
  async function articles(query, offset) {
    const d = await get(`${WIKI}&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=20&gsroffset=${offset}&prop=extracts&exintro=1&explaintext=1&exlimit=20`);
    return shuffle(Object.values(d.query?.pages || {}))
      .filter(p => p.extract && !/^List of/.test(p.title))
      .map(p => ({ title: p.title, text: p.extract, url: `https://en.wikipedia.org/?curid=${p.pageid}` }));
  }
  const randomArticles = () => articles(TOPICS[rand(TOPICS.length)], rand(150));

  const sentencesOf = text => text.split('\n').flatMap(p => p.match(/[^.!?]+[.!?](?=\s|$)/g) || []).map(s => s.trim());
  const clean = s => !/[()\[\]{}=;\/\\]|\s[,.]|\b[A-Z]\.$/.test(s) && /^[A-Z]/.test(s) && s.split(' ').length >= 6;
  // A plural or past tense counts as common as its base word.
  const rankOf = w => {
    const forms = [w];
    for (const [end, add] of [['ies', 'y'], ['ied', 'y'], ['es', ''], ['s', ''], ['ed', ''], ['ed', 'e'], ['ing', ''], ['ing', 'e'], ['ly', '']])
      if (w.endsWith(end)) forms.push(w.slice(0, -end.length) + add);
    const found = forms.filter(f => f.length > 2).map(f => ranks.get(f)).filter(Boolean);
    return ranks.has(w) && found.length ? Math.min(...found) : 0;
  };
  // Lower-case words only, so names and acronyms are never blanked.
  const tokens = s => [...s.matchAll(/(?<![\w'’-])[a-z]+(?![\w'’-])/g)].map(m => ({ word: m[0], at: m.index, rank: rankOf(m[0]) }));
  const mark = (s, picks) => [...picks].sort((a, b) => b.at - a.at)
    .reduce((out, t) => `${out.slice(0, t.at)}{${t.word}}${out.slice(t.at + t.word.length)}`, s);

  function pickTarget(sentence, level, seen) {
    const [lo, hi] = BANDS[level];
    const fit = tokens(sentence).filter(t => t.word.length >= 7 && t.rank >= lo && t.rank <= hi && !seen.has(t.word));
    return fit.length ? fit[rand(fit.length)] : null;
  }

  function item(sentence, token, art, level, revisit) {
    return { s: mark(sentence, [token]), word: token.word, rank: token.rank, level: `level ${level + 1}`, source: art.title, url: art.url, revisit };
  }

  async function sentences(count, level, seen, missed) {
    await loadRanks();
    const out = [], used = new Set();
    const usable = s => clean(s) && s.length >= 80 && s.length <= 220;

    // Words you got wrong before come back in a new sentence.
    for (const word of shuffle(missed).slice(0, 3)) {
      for (const art of await articles(`"${word}"`, rand(10))) {
        const s = sentencesOf(art.text).find(x => usable(x) && !seen.has(x) && tokens(x).some(t => t.word === word));
        if (s) { out.push(item(s, tokens(s).find(t => t.word === word), art, level, true)); used.add(word); break; }
      }
    }

    for (let tries = 0; out.length < count && tries < 6; tries++) {
      for (const art of await randomArticles()) {
        if (out.length >= count) break;
        for (const s of shuffle(sentencesOf(art.text))) {
          if (!usable(s) || seen.has(s)) continue;
          const t = pickTarget(s, level, new Set([...seen, ...used]));
          if (t) { out.push(item(s, t, art, level, false)); used.add(t.word); break; }
        }
      }
    }
    if (out.length < count) throw new Error('Could not build enough questions');
    return shuffle(out);
  }

  async function passage(level, seen) {
    await loadRanks();
    const wanted = 14 + level * 2;
    for (let tries = 0; tries < 6; tries++) {
      for (const art of await randomArticles()) {
        if (seen.has(art.title)) continue;
        const all = sentencesOf(art.text.split('\n')[0]).filter(Boolean);
        if (all.length < 5 || !all.every(clean)) continue;
        const sents = all.slice(0, 8);
        if (sents.join(' ').length < 450 || sents.join(' ').length > 1400) continue;
        let total = 0;
        const marked = sents.map((s, i) => {
          if (i === 0 || i === sents.length - 1) return s;
          const picks = [];
          // Rarest first, never two neighbouring words.
          const cands = tokens(s).filter(t => t.word.length >= 3 && t.rank > 150).sort((a, b) => b.rank - a.rank);
          const share = Math.ceil(wanted / (sents.length - 2));
          for (const t of cands) {
            if (picks.length >= share) break;
            const adjacent = picks.some(p => {
              const [a, b] = p.at < t.at ? [p, t] : [t, p];
              return /^\s*$/.test(s.slice(a.at + a.word.length, b.at));
            });
            if (!adjacent && !picks.some(p => p.word === t.word)) picks.push(t);
          }
          total += picks.length;
          return mark(s, picks);
        });
        if (total >= 10) return { title: art.title, url: art.url, text: marked.join(' ') };
      }
    }
    throw new Error('Could not find a suitable passage');
  }

  async function define(word) {
    try {
      const d = await get(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
      return d[0].meanings.slice(0, 2).map(m => `${m.partOfSpeech}: ${m.definitions[0].definition}`).join(' | ');
    } catch (e) { return ''; }
  }

  return { sentences, passage, define, levels: BANDS.length };
})();

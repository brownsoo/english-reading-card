// 단어 일치 채점. 발음을 재지 않고, 음성인식이 알아들은 글자와 문장의 단어를 비교한다.
(function (root) {
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const num = n => n < 20 ? ONES[n] : n < 100 ? TENS[n / 10 | 0] + (n % 10 ? ' ' + ONES[n % 10] : '')
    : n < 1000 ? ONES[n / 100 | 0] + ' hundred' + (n % 100 ? ' ' + num(n % 100) : '') : String(n);
  const SHORT = {
    "can't": 'can not', cannot: 'can not', "won't": 'will not', "let's": 'let us', its: 'it is', im: 'i am',
    gonna: 'going to', wanna: 'want to', '1st': 'first', '2nd': 'second', '3rd': 'third', mr: 'mister', ok: 'okay'
  };
  // 소리가 같아서 음성인식이 구별할 수 없는 단어는 같은 단어로 본다.
  const SAME = {};
  ('to too two|for four|i eye|one won|read red|see sea|be bee|by buy bye|here hear|there their|no know|write right|eight ate|' +
   'blue blew|son sun|new knew|our hour|meet meat|week weak|wear where|flower flour|hi high|dear deer|would wood|' +
   'you u|are r|why y|tea t|oh o|whole hole|tail tale|pair pear|plane plain|gray grey|color colour|favorite favourite|mom mum|' +
   'made maid|wait weight|way weigh|road rode|sale sail|night knight|nose knows|threw through|piece peace|some sum|its it')
    .split('|').forEach(g => { const w = g.split(' '); w.forEach(x => SAME[x] = w[0]); });

  function tokens(text) {
    return String(text).toLowerCase().replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/\b(\d{1,2}):00\b/g, "$1 o'clock")
      .replace(/[^a-z0-9']+/g, ' ').split(' ').map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean)
      .flatMap(w => {
        if (/^\d{1,3}$/.test(w)) return num(+w).split(' ');
        if (SHORT[w]) return SHORT[w].split(' ');
        const m = /^(it|he|she|that|what|where|there|who|here|how)'s$/.exec(w);
        if (m) return [m[1], 'is'];
        w = w.replace(/n't$/, ' not').replace(/'re$/, ' are').replace(/'m$/, ' am').replace(/'ve$/, ' have').replace(/'ll$/, ' will').replace(/'d$/, ' would');
        return w.split(' ').map(x => x.replace(/'/g, '')).filter(Boolean);
      });
  }
  const canon = w => SAME[w] || w;
  // like/likes, play/played처럼 끝소리만 다르면 반만 인정한다.
  function ending(a, b) {
    if (a.length > b.length) [a, b] = [b, a];
    if (a.length < 3) return false;
    const e = a.replace(/e$/, ''), y = a.replace(/y$/, 'i');
    return ['s', 'es', 'd', 'ed', 'ing'].some(x => b === a + x || b === e + x || b === y + x);
  }
  const credit = (a, b) => canon(a) === canon(b) ? 1 : ending(a, b) ? .5 : 0;

  // 말한 순서대로 가장 많이 맞는 짝을 찾는다. 다시 말하거나 덧붙인 말은 깎지 않는다.
  function align(want, got) {
    const n = want.length, m = got.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    const moves = (i, j) => {
      const o = [];
      if (i && j) { const c = credit(want[i - 1], got[j - 1]); if (c) o.push([1, 1, c]); }
      if (i && j > 1 && want[i - 1] === got[j - 2] + got[j - 1]) o.push([1, 2, 1]);
      if (i > 1 && j && want[i - 2] + want[i - 1] === got[j - 1]) o.push([2, 1, 1]);
      if (i) o.push([1, 0, 0]);
      if (j) o.push([0, 1, 0]);
      return o;
    };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++)
      for (const [a, b, c] of moves(i, j)) D[i][j] = Math.max(D[i][j], D[i - a][j - b] + a * c);
    const out = new Array(n).fill(0);
    for (let i = n, j = m; i || j;) {
      const [a, b, c] = moves(i, j).find(([a, b, c]) => D[i - a][j - b] + a * c === D[i][j]);
      for (let k = 1; k <= a; k++) out[i - k] = c;
      i -= a; j -= b;
    }
    return out;
  }
  // 문장을 화면에 보이는 단어로 나누고 단어마다 0~1점을 준다.
  function score(sentence, heard) {
    const words = sentence.split(/\s+/).filter(w => tokens(w).length), parts = words.map(tokens);
    const got = align(parts.flat(), tokens(heard));
    let at = 0;
    const marks = parts.map(p => { const s = got.slice(at, at += p.length); return s.reduce((a, b) => a + b, 0) / p.length; });
    return { words, marks, score: total(marks) };
  }
  const total = marks => marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / marks.length * 100) : 0;
  root.Score = { score, total, tokens };
})(typeof window === 'undefined' ? globalThis : window);

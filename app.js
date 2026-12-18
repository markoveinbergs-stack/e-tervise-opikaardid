/* E-tervise õpikaardid. Rakendus töötab ilma väliste teekide ja andmeteenuseta. */
(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('cards-data').textContent);
  const cards = data.cards;
  const byId = new Map(cards.map(card => [card.id, card]));
  const chapters = new Map(data.chapters.map(chapter => [chapter.id, chapter]));
  const STORAGE_KEY = 'e-tervise-opikaardid-v1';
  const $ = id => document.getElementById(id);
  const normalize = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('et').replace(/\s+/g, ' ').trim();
  const searchable = new Map(cards.map(card => [card.id, normalize(card.term + ' ' + card.definition)]));
  const statusNames = { new: 'Õppimata', review: 'Kordamiseks', known: 'Selge' };
  const modes = ['cards', 'quiz', 'list'];
  const state = { chapter: 'all', mode: 'cards', search: '', filter: 'all', direction: 'term', current: null, revealed: false, order: null, quiz: null, mistakeIds: null, listLimit: 40 };
  let storageAvailable = true;
  let records = loadRecords();
  let toastTimer;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function loadRecords() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      const result = {};
      if (saved && saved.version === 1 && saved.records && typeof saved.records === 'object') {
        for (const [id, record] of Object.entries(saved.records)) {
          if (byId.has(id) && record && ['known', 'review'].includes(record.status)) {
            result[id] = { status: record.status, updated: String(record.updated || '') };
          }
        }
      }
      return result;
    } catch { return {}; }
  }
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, records })); }
    catch {
      storageAvailable = false;
      $('save-note').textContent = 'Õpiseis säilib praeguse lehe avamise ajal';
      toast('Brauser ei lubanud õpiseisu säilitada. Praegu saad siiski edasi õppida.');
    }
  }
  function toast(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3600);
  }
  function announce(message) { $('announcement').textContent = message; }
  function status(card) { return records[card.id]?.status || 'new'; }
  function shuffled(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function basePool() {
    const query = normalize(state.search);
    return cards.filter(card => (state.chapter === 'all' || card.chapter === Number(state.chapter)) && (!query || searchable.get(card.id).includes(query)));
  }
  function pool() {
    let result = basePool().filter(card => (state.filter === 'all' || status(card) === state.filter) && (!state.mistakeIds || state.mistakeIds.has(card.id)));
    if (state.order) {
      const positions = new Map(state.order.map((id, i) => [id, i]));
      result = result.sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity));
    }
    return result;
  }
  function readHash() {
    const params = new URLSearchParams(location.hash.slice(1));
    const chapter = params.get('chapter');
    state.chapter = chapter !== null && chapters.has(Number(chapter)) ? String(Number(chapter)) : 'all';
    state.mode = modes.includes(params.get('mode')) ? params.get('mode') : 'cards';
  }
  function updateHash() {
    const params = new URLSearchParams();
    if (state.chapter !== 'all') params.set('chapter', state.chapter);
    if (state.mode !== 'cards') params.set('mode', state.mode);
    const hash = params.toString();
    try { history.replaceState(null, '', location.pathname + location.search + (hash ? '#' + hash : '')); }
    catch { /* Õppimine töötab ka failina avatud lehel. */ }
  }
  function selectChapter(chapter) {
    state.chapter = chapter;
    state.current = null;
    state.revealed = false;
    state.quiz = null;
    state.mistakeIds = null;
    state.listLimit = 40;
    render();
    updateHash();
  }
  function initializeChapters() {
    const options = [{ id: 'all', title: 'Kõik mõisted' }, ...data.chapters];
    for (const chapter of options) {
      const id = String(chapter.id);
      const count = id === 'all' ? cards.length : cards.filter(card => card.chapter === chapter.id).length;
      const button = element('button', 'chapter-button');
      button.type = 'button';
      button.dataset.chapter = id;
      button.title = chapter.title;
      button.append(element('span', 'chapter-number', id === 'all' ? '◫' : id === '0' ? 'S' : id.padStart(2, '0')), element('span', 'chapter-name', chapter.title), element('span', 'chapter-count', String(count)));
      button.addEventListener('click', () => selectChapter(id));
      $('chapter-list').append(button);
      const option = element('option', '', (id === 'all' || id === '0' ? '' : id + '. ') + chapter.title);
      option.value = id;
      $('chapter-select').append(option);
    }
  }
  function renderStats() {
    const known = cards.filter(card => status(card) === 'known').length;
    const percentage = Math.round(100 * known / cards.length);
    $('known-summary').textContent = `${known} / ${cards.length} selge`;
    $('progress-percent').replaceChildren(document.createTextNode(String(percentage)), element('span', '', '%'));
    $('progress-ring').style.setProperty('--progress', percentage + '%');
    $('progress-ring').setAttribute('aria-label', `${percentage}% mõistetest märgitud selgeks`);
    const base = basePool();
    const selected = pool();
    $('selection-count').textContent = `${selected.length} ${selected.length === 1 ? 'mõiste' : 'mõistet'}` + (state.mistakeIds ? ' · viimase katse eksimused' : '');
    $('scope-stats').textContent = `${base.filter(card => status(card) === 'known').length} selge · ${base.filter(card => status(card) === 'review').length} kordamiseks`;
  }
  function render() {
    const chapter = chapters.get(Number(state.chapter));
    $('scope-label').textContent = state.mistakeIds ? 'VIIMASE KATSE EKSIMUSED' : state.chapter === 'all' ? 'KOGU AABITS' : state.chapter === '0' ? 'SISSEJUHATUS' : `PEATÜKK ${state.chapter}`;
    $('scope-title').textContent = state.mistakeIds ? 'Harjuta neid veel' : state.chapter === 'all' ? 'Kõik mõisted' : chapter.title;
    $('chapter-select').value = state.chapter;
    $('status-filter').value = state.filter;
    for (const button of $('chapter-list').children) {
      const active = button.dataset.chapter === state.chapter;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
    }
    for (const mode of modes) {
      const active = mode === state.mode;
      $('tab-' + mode).setAttribute('aria-selected', String(active));
      $('tab-' + mode).tabIndex = active ? 0 : -1;
      $('view-' + mode).hidden = !active;
    }
    renderStats();
    if (state.mode === 'cards') renderCard();
    if (state.mode === 'quiz') renderQuiz();
    if (state.mode === 'list') renderDictionary();
  }
  function sourceUrl(card) {
    if (card.source) return card.source;
    if (card.term.startsWith('Valideerimisandmed')) return 'https://developers.google.com/machine-learning/glossary#validation_set';
    if (card.term.startsWith('Avatud kaaludega')) return 'https://opensource.org/ai/open-source-ai-definition';
    if (card.term.startsWith('Kahefaktoriline')) return 'https://csrc.nist.gov/glossary';
    return 'https://teabekeskus.tehik.ee/et/terminoloogiastandardid';
  }
  function renderCard() {
    const selected = pool();
    $('card-stage').hidden = !selected.length;
    $('cards-empty').hidden = !!selected.length;
    if (!selected.length) {
      $('empty-title').textContent = state.filter === 'review' && !state.search ? 'Praegu pole siin kordamiskaarte' : 'Selles valikus pole kaarte';
      $('empty-description').textContent = state.filter === 'review' && !state.search ? 'Keerulisema kaardi juures vali „Harjutan veel“ või jätka teiste kaartidega.' : 'Muuda otsingut või õpiseisu filtrit.';
      state.current = null;
      return;
    }
    let index = selected.findIndex(card => card.id === state.current);
    if (index < 0) { index = 0; state.current = selected[0].id; state.revealed = false; }
    const card = selected[index];
    const first = state.direction === 'term' ? card.term : card.definition;
    const second = state.direction === 'term' ? card.definition : card.term;
    const chapter = chapters.get(card.chapter);
    $('card-chapter').textContent = card.chapter === 0 ? chapter.title : `${card.chapter}. ${chapter.title}`;
    $('card-chapter').title = chapter.title;
    $('card-status').textContent = statusNames[status(card)];
    $('card-status').dataset.status = status(card);
    $('card-side').textContent = state.revealed ? (state.direction === 'term' ? 'SELGITUS' : 'MÕISTE') : (state.direction === 'term' ? 'MÕISTE' : 'SELGITUS');
    $('card-question').textContent = first;
    $('card-question').classList.toggle('definition-first', state.direction === 'definition' && !state.revealed);
    $('card-answer').textContent = second;
    $('card-answer').classList.toggle('term-answer', state.direction === 'definition');
    $('card-answer').hidden = !state.revealed;
    $('flashcard').classList.toggle('revealed', state.revealed);
    $('flashcard').setAttribute('aria-expanded', String(state.revealed));
    $('flashcard').setAttribute('aria-label', `${state.revealed ? second : first}. ${state.revealed ? 'Peida vastus' : 'Näita vastust'}.`);
    $('flip-hint').replaceChildren(element('span', '', '↻'), document.createTextNode(state.revealed ? ' Tagasi küsimuse juurde ' : state.direction === 'term' ? ' Näita selgitust ' : ' Näita mõistet '), element('kbd', '', 'tühik'));
    $('mark-known').disabled = $('mark-review').disabled = !state.revealed;
    $('card-position').textContent = String(index + 1);
    $('card-total').textContent = ' / ' + selected.length;
    $('previous').disabled = $('next').disabled = selected.length < 2;
    $('card-source').href = sourceUrl(card);
    $('card-source').parentElement.classList.toggle('has-source', state.revealed);
    $('supplemental-note').textContent = state.revealed && card.supplemental ? '† Täpsustav lisamõiste' : '';
  }
  function flip() {
    if (!pool().length) return;
    state.revealed = !state.revealed;
    renderCard();
    const card = byId.get(state.current);
    announce(state.revealed ? (state.direction === 'term' ? card.definition : card.term) : 'Küsimus uuesti nähtaval.');
  }
  function move(delta) {
    const selected = pool();
    if (!selected.length) return;
    const index = Math.max(0, selected.findIndex(card => card.id === state.current));
    state.current = selected[(index + delta + selected.length) % selected.length].id;
    state.revealed = false;
    renderCard();
    announce(`Kaart ${((index + delta + selected.length) % selected.length) + 1} / ${selected.length}.`);
  }
  function mark(nextStatus) {
    if (!state.revealed || !byId.has(state.current)) return;
    const before = pool();
    const index = before.findIndex(card => card.id === state.current);
    const oldId = state.current;
    records[oldId] = { status: nextStatus, updated: new Date().toISOString() };
    persist();
    const after = pool();
    const remains = after.some(card => card.id === oldId);
    state.current = after.length ? after[(index + (remains ? 1 : 0)) % after.length].id : null;
    state.revealed = false;
    renderStats();
    renderCard();
    announce(nextStatus === 'known' ? 'Mõiste märgitud selgeks.' : 'Mõiste lisatud kordamiseks.');
  }
  function startQuiz() {
    const selected = pool();
    if (!selected.length) return;
    const questions = shuffled(selected).slice(0, Math.min(10, selected.length)).map(card => {
      const seenTerms = new Set([normalize(card.term)]);
      const candidates = shuffled(cards.filter(other => other.chapter === card.chapter)).concat(shuffled(cards));
      const distractors = [];
      for (const other of candidates) {
        const key = normalize(other.term);
        if (other.id === card.id || seenTerms.has(key) || normalize(other.definition) === normalize(card.definition)) continue;
        seenTerms.add(key);
        distractors.push(other);
        if (distractors.length === 3) break;
      }
      return { card, options: shuffled([card, ...distractors]), selected: null };
    });
    state.quiz = { questions, index: 0, finished: false, started: new Date().toISOString(), scope: state.chapter === 'all' ? 'Kõik mõisted' : chapters.get(Number(state.chapter)).title };
    renderQuiz();
    $('quiz-question').focus({ preventScroll: true });
  }
  function renderQuiz() {
    const quiz = state.quiz;
    $('quiz-start').hidden = !!quiz;
    $('quiz-active').hidden = !quiz || quiz.finished;
    $('quiz-result').hidden = !quiz || !quiz.finished;
    $('start-quiz').disabled = !pool().length;
    const length = Math.min(10, pool().length);
    $('quiz-length-label').textContent = `${length} ${length === 1 ? 'küsimus' : 'küsimust'}`;
    if (!quiz) return;
    if (quiz.finished) { renderResults(); return; }
    const question = quiz.questions[quiz.index];
    const answered = question.selected !== null;
    const score = quiz.questions.filter(q => q.selected === q.card.id).length;
    $('quiz-position').textContent = `Küsimus ${quiz.index + 1} / ${quiz.questions.length}`;
    $('quiz-score').textContent = `${score} ${score === 1 ? 'õige vastus' : 'õiget vastust'}`;
    $('quiz-progress').max = quiz.questions.length;
    $('quiz-progress').value = quiz.index + (answered ? 1 : 0);
    $('quiz-question').textContent = question.card.definition;
    $('quiz-question').tabIndex = -1;
    $('quiz-answers').replaceChildren();
    question.options.forEach((card, index) => {
      const button = element('button', 'answer-button');
      button.type = 'button';
      button.dataset.cardId = card.id;
      button.disabled = answered;
      if (answered) {
        button.classList.toggle('correct', card.id === question.card.id);
        button.classList.toggle('incorrect', card.id === question.selected && card.id !== question.card.id);
        button.classList.toggle('faded', card.id !== question.selected && card.id !== question.card.id);
      }
      button.append(element('span', 'answer-number', String(index + 1)), element('span', '', card.term));
      button.addEventListener('click', () => answerQuiz(card.id));
      $('quiz-answers').append(button);
    });
    $('quiz-feedback').hidden = !answered;
    $('quiz-next').disabled = !answered;
    $('quiz-next').textContent = quiz.index === quiz.questions.length - 1 ? 'Vaata tulemust →' : 'Järgmine küsimus →';
    if (answered) {
      const correct = question.selected === question.card.id;
      $('quiz-feedback').classList.toggle('incorrect', !correct);
      $('quiz-feedback').replaceChildren(element('strong', '', correct ? 'Õige vastus!' : 'Seekord läks teisiti. Õige mõiste: ' + question.card.term + '.'));
      if (!correct) {
        const selected = byId.get(question.selected);
        $('quiz-feedback').append(element('p', '', `Sinu valik „${selected.term}“ tähendab: ${selected.definition}`));
      }
    }
  }
  function answerQuiz(id) {
    const quiz = state.quiz;
    if (!quiz || quiz.finished) return;
    const question = quiz.questions[quiz.index];
    if (question.selected !== null || !question.options.some(card => card.id === id)) return;
    question.selected = id;
    if (id !== question.card.id) {
      records[question.card.id] = { status: 'review', updated: new Date().toISOString() };
      persist();
    }
    renderStats();
    renderQuiz();
    $('quiz-next').focus({ preventScroll: true });
  }
  function nextQuestion() {
    const quiz = state.quiz;
    if (!quiz || quiz.finished || quiz.questions[quiz.index].selected === null) return;
    if (quiz.index + 1 === quiz.questions.length) { quiz.finished = true; quiz.finishedAt = new Date().toISOString(); }
    else quiz.index++;
    renderQuiz();
    if (!quiz.finished) $('quiz-question').focus({ preventScroll: true });
    else { $('result-title').tabIndex = -1; $('result-title').focus({ preventScroll: true }); }
  }
  function renderResults() {
    const quiz = state.quiz;
    const mistakes = quiz.questions.filter(q => q.selected !== q.card.id);
    const score = quiz.questions.length - mistakes.length;
    $('result-score').textContent = `${score} / ${quiz.questions.length}`;
    $('result-title').textContent = mistakes.length ? 'Hea koht järgmise sammu jaoks.' : 'Kõik vastused õigesti!';
    $('result-description').textContent = mistakes.length ? `${mistakes.length} ${mistakes.length === 1 ? 'mõiste vajab veel harjutamist. See on' : 'mõistet vajab veel harjutamist. Need on'} nüüd ka kordamise valikus.` : 'Proovi järgmist peatükki või uut küsimuste komplekti.';
    $('review-mistakes').hidden = !mistakes.length;
    $('restart-quiz').disabled = !pool().length;
    $('mistakes-list').replaceChildren();
    for (const question of mistakes) {
      const item = element('div', 'mistake-item');
      item.append(element('strong', '', question.card.term), element('p', '', question.card.definition));
      $('mistakes-list').append(item);
    }
  }
  function reviewMistakes() {
    const quiz = state.quiz;
    if (!quiz) return;
    state.mistakeIds = new Set(quiz.questions.filter(q => q.selected !== q.card.id).map(q => q.card.id));
    if (!state.mistakeIds.size) return;
    state.filter = 'review';
    state.search = '';
    $('search').value = '';
    state.mode = 'cards';
    state.current = null;
    state.revealed = false;
    render();
    updateHash();
  }
  function downloadResult() {
    const quiz = state.quiz;
    if (!quiz?.finished) return;
    const score = quiz.questions.filter(q => q.selected === q.card.id).length;
    const lines = ['E-TERVISE ENESEKONTROLL', `Kuupäev: ${new Date(quiz.finishedAt).toLocaleString('et-EE')}`, `Teema: ${quiz.scope}`, `Tulemus: ${score}/${quiz.questions.length}`, '', ...quiz.questions.flatMap((q, i) => [`${i + 1}. ${q.card.definition}`, `Sinu vastus: ${byId.get(q.selected).term}`, `Õige vastus: ${q.card.term}`, `Tulemus: ${q.selected === q.card.id ? 'õige' : 'vajab harjutamist'}`, '']), 'Alus: E-tervise aabits, https://www.lib.ttu.ee/e-tervis/', 'Enesekontrolli õppimist toetav tulemus.'];
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const link = element('a'); link.href = url; link.download = 'e-tervise-enesekontroll.txt';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function renderDictionary() {
    const selected = pool();
    const fragment = document.createDocumentFragment();
    for (const card of selected.slice(0, state.listLimit)) {
      const item = element('article', 'dictionary-item');
      const top = element('div', 'dictionary-item-top');
      const term = element('button', 'dictionary-term', card.term + (card.supplemental ? ' †' : ''));
      term.addEventListener('click', () => { state.mode = 'cards'; state.current = card.id; state.revealed = false; render(); updateHash(); $('flashcard').focus({ preventScroll: true }); });
      top.append(term, element('span', 'card-status', statusNames[status(card)]));
      const meta = element('div', 'dictionary-meta');
      meta.append(element('span', '', chapters.get(card.chapter).title));
      const source = element('a', '', 'Allikas ↗'); source.href = sourceUrl(card); source.target = '_blank'; source.rel = 'noopener';
      meta.append(source);
      item.append(top, element('p', '', card.definition), meta);
      fragment.append(item);
    }
    if (!selected.length) fragment.append(element('p', 'quiet', 'Ühtegi vastet ei leitud. Muuda otsingut või filtrit.'));
    $('dictionary').replaceChildren(fragment);
    $('load-more').hidden = selected.length <= state.listLimit;
    $('dictionary-count').textContent = `Näidatud ${Math.min(selected.length, state.listLimit)} / ${selected.length} mõistet`;
  }
  function changeFilters() {
    state.current = null; state.revealed = false; state.quiz = null; state.mistakeIds = null; state.listLimit = 40;
    render();
  }

  readHash();
  initializeChapters();
  $('flashcard').addEventListener('click', flip);
  $('previous').addEventListener('click', () => move(-1));
  $('next').addEventListener('click', () => move(1));
  $('mark-known').addEventListener('click', () => mark('known'));
  $('mark-review').addEventListener('click', () => mark('review'));
  $('chapter-select').addEventListener('change', event => selectChapter(event.target.value));
  $('search').addEventListener('input', event => { state.search = event.target.value; changeFilters(); });
  $('status-filter').addEventListener('change', event => { state.filter = event.target.value; changeFilters(); });
  $('direction').addEventListener('change', event => { state.direction = event.target.value; state.revealed = false; renderCard(); });
  $('shuffle').addEventListener('click', () => { state.order = shuffled(cards.map(card => card.id)); state.current = null; state.revealed = false; renderCard(); toast('Kaardid on segatud.'); });
  $('clear-filters').addEventListener('click', () => { state.filter = 'all'; state.search = ''; $('search').value = ''; changeFilters(); });
  document.querySelectorAll('[data-mode]').forEach(button => {
    button.addEventListener('click', () => { state.mode = button.dataset.mode; render(); updateHash(); });
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      let index = modes.indexOf(state.mode);
      index = event.key === 'Home' ? 0 : event.key === 'End' ? modes.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + modes.length) % modes.length;
      state.mode = modes[index]; render(); updateHash(); $('tab-' + state.mode).focus();
    });
  });
  $('start-quiz').addEventListener('click', startQuiz);
  $('restart-quiz').addEventListener('click', startQuiz);
  $('quiz-next').addEventListener('click', nextQuestion);
  $('review-mistakes').addEventListener('click', reviewMistakes);
  $('download-result').addEventListener('click', downloadResult);
  $('load-more').addEventListener('click', () => { state.listLimit += 40; renderDictionary(); });
  $('copy-link').addEventListener('click', async () => {
    updateHash();
    try { await navigator.clipboard.writeText(location.href); toast('Teema link on kopeeritud.'); }
    catch { toast('Teema link on aadressiribal. Saad selle sealt kopeerida.'); }
  });
  $('help-open').addEventListener('click', () => $('help-dialog').showModal());
  $('help-close').addEventListener('click', () => $('help-dialog').close());
  $('reset-progress').addEventListener('click', () => $('reset-dialog').showModal());
  $('reset-cancel').addEventListener('click', () => $('reset-dialog').close());
  $('reset-confirm').addEventListener('click', () => {
    records = {}; persist(); state.quiz = null; state.current = null; state.revealed = false; state.mistakeIds = null; state.filter = 'all';
    $('reset-dialog').close(); render(); toast('Õpiseis on tühjendatud.');
  });
  document.querySelector('.brand').addEventListener('click', event => { event.preventDefault(); state.mode = 'cards'; state.search = ''; state.filter = 'all'; $('search').value = ''; selectChapter('all'); });
  window.addEventListener('hashchange', () => { readHash(); state.current = null; state.revealed = false; state.quiz = null; state.mistakeIds = null; render(); });
  document.addEventListener('keydown', event => {
    if ($('help-dialog').open || $('reset-dialog').open || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.target.closest('input,select,textarea,[contenteditable=true]')) return;
    const interactive = event.target.closest('button,a,summary');
    if (state.mode === 'cards') {
      if ([' ', 'Enter'].includes(event.key) && !interactive) { event.preventDefault(); flip(); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
      if (event.key === '1') { event.preventDefault(); mark('review'); }
      if (event.key === '2') { event.preventDefault(); mark('known'); }
    }
    if (state.mode === 'quiz' && state.quiz && !state.quiz.finished) {
      const index = Number(event.key) - 1;
      if (/^[1-4]$/.test(event.key)) { event.preventDefault(); const q = state.quiz.questions[state.quiz.index]; if (q.options[index]) answerQuiz(q.options[index].id); }
      if (event.key === 'Enter' && !interactive) { event.preventDefault(); nextQuestion(); }
    }
  });
  render();
  if (!storageAvailable) $('save-note').textContent = 'Õpiseis säilib praeguse lehe avamise ajal';
})();

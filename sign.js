const $ = id => document.getElementById(id);
const board = $('board');
const dialog = $('designer');
const form = $('design-form');
const fields = form.elements;
const status = $('status');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const defaults = {
  width: 623, height: 219, columns: 10, rows: 1,
  minColumns: 1, maxColumns: 40, minRows: 1, maxRows: 16,
  message: '', font: 'mono', foreground: '#f4edda', background: '#000000',
  interval: 115, sound: 'original'
};
let design = { ...defaults };
let reels = [];
let running = false;

const fonts = { mono: 'monospace', sans: 'system-ui, sans-serif', serif: 'Georgia, serif' };
const alphabet = Array.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ ');
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function characters(line) {
  return segmenter ? Array.from(segmenter.segment(line), item => item.segment) : Array.from(line);
}

function card(value, appearance) {
  return { id: 'text:' + value, kind: 'text', value, appearance };
}

// Both halves crop the same full-card content. New card kinds can add their own
// renderer here without changing reel planning, timing or the hinge animation.
const renderers = {
  text(surface, content) {
    surface.firstElementChild.textContent = content.value;
  }
};

function createSurface(className, parent) {
  const half = document.createElement('div');
  half.className = className;
  const face = document.createElement('div');
  face.className = 'face';
  const glyph = document.createElement('span');
  glyph.className = 'glyph';
  face.append(glyph);
  half.append(face);
  parent.append(half);
  return { half, face, card: null };
}

function paintCard(surface, content) {
  if (surface.card === content) return;
  const { font, foreground, background } = content.appearance;
  surface.half.style.setProperty('--card-background', background);
  surface.half.style.setProperty('--card-foreground', foreground);
  surface.half.style.setProperty('--card-font', fonts[font]);
  renderers[content.kind](surface.face, content);
  surface.card = content;
}

function paintReel(reel, current, next, phase = 0) {
  const moving = phase > 0 && !reduceMotion.matches;
  const falling = phase < .54;
  paintCard(reel.upper, moving ? next : current);
  paintCard(reel.lower, current);
  reel.leaf.half.hidden = !moving;
  if (!moving) return;
  const angle = falling
    ? -90 * (phase / .54) ** 1.5
    : 90 * ((1 - phase) / .46) ** 1.8;
  const leaf = reel.leaf.half;
  leaf.className = falling ? 'half upper leaf' : 'half lower leaf';
  leaf.style.transform = 'rotateX(' + angle + 'deg)';
  leaf.style.setProperty('--leaf-light', 1 - .55 * Math.abs(angle) / 90);
  paintCard(reel.leaf, falling ? current : next);
}

function makeReel(value, appearance) {
  const element = document.createElement('div');
  element.className = 'reel';
  element.setAttribute('aria-hidden', 'true');
  const reel = {
    upper: createSurface('half upper', element),
    lower: createSurface('half lower', element),
    leaf: createSurface('half upper leaf', element),
    current: card(value, appearance)
  };
  const hinge = document.createElement('div');
  hinge.className = 'hinge';
  element.append(hinge);
  paintReel(reel, reel.current);
  board.append(element);
  return reel;
}

function describeBoard() {
  const text = reels.map(row => row.map(reel => reel.current.value).join('').trimEnd()).join(' / ');
  board.setAttribute('aria-label', 'Split-flap display showing ' + (text.trim() || 'a blank message'));
}

function randomCharacter(exclude) {
  const excluded = alphabet.indexOf(exclude);
  const index = Math.floor(Math.random() * (alphabet.length - Number(excluded !== -1)));
  return alphabet[excluded !== -1 && index >= excluded ? index + 1 : index];
}

function layout(next, randomStart = false) {
  const old = reels;
  const lines = messageRows(next.message);
  board.style.setProperty('--board-width', next.width + 'px');
  board.style.setProperty('--board-ratio', next.width + ' / ' + next.height);
  board.style.setProperty('--columns', next.columns);
  board.style.setProperty('--rows', next.rows);
  board.replaceChildren();
  const appearance = { font: next.font, foreground: next.foreground, background: next.background };
  reels = Array.from({ length: next.rows }, (_, y) =>
    Array.from({ length: next.columns }, (_, x) => {
      const value = randomStart
        ? randomCharacter(lines[y]?.[x] ?? ' ')
        : old[y]?.[x]?.current.value ?? randomCharacter();
      return makeReel(value, appearance);
    }));
  $('quick-controls').hidden = next.rows !== 1;
  $('quick-message').maxLength = next.columns;
  if (next.rows === 1) $('quick-message').value = next.message;
  describeBoard();
}

function messageRows(text) {
  return text.split('\n').map(characters);
}

function targetCards(next) {
  const lines = messageRows(next.message);
  const appearance = { font: next.font, foreground: next.foreground, background: next.background };
  return reels.map((row, y) => row.map((_, x) => card(lines[y]?.[x] ?? ' ', appearance)));
}

function reelPlans(targets) {
  const appearance = targets[0][0].appearance;
  const catalog = new Map();
  const add = content => catalog.set(content.id, content);
  alphabet.forEach(value => add(card(value, appearance)));
  reels.forEach(row => row.forEach(reel => add(reel.current)));
  targets.forEach(row => row.forEach(add));
  const sequence = Array.from(catalog.values());
  const positions = new Map(sequence.map((content, index) => [content.id, index]));
  const plans = [];
  reels.forEach((row, y) => row.forEach((reel, x) => {
    const target = targets[y][x];
    const from = positions.get(reel.current.id);
    const to = positions.get(target.id);
    const count = (to - from + sequence.length) % sequence.length;
    if (!count) return;

    plans.push({
      reel, target, sequence, from, count, nextSound: 1,
      period: design.interval * (.88 + Math.random() * .24),
      delay: Math.min(180, x * 15 + y * 20) + Math.random() * 50
    });
  }));
  return plans;
}

const soundProfiles = {
  original: { rate: 1, cutoff: 18000, gain: .44 },
  soft: { rate: 1.18, cutoff: 1800, gain: .32 },
  heavy: { rate: .76, cutoff: 3600, gain: .52 },
  upload: { rate: 1, cutoff: 18000, gain: .44 }
};
const originalBytes = fetch('split-flap-clack.wav')
  .then(response => response.ok ? response.arrayBuffer() : null).catch(() => null);
let audio;
let compressor;
let original;
let uploaded;

function audioContext() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    compressor = audio.createDynamicsCompressor();
    compressor.connect(audio.destination);
  }
  return audio;
}

function soundBuffer(name) {
  return name === 'upload' ? uploaded : original;
}

async function enableSound(name) {
  if (name === 'mute') return false;
  try {
    const context = audioContext();
    await context.resume();
    if (name !== 'upload' && !original) {
      const bytes = await originalBytes;
      if (bytes) original = await context.decodeAudioData(bytes.slice(0));
    }
    return Boolean(soundBuffer(name)) && context.state === 'running';
  } catch {
    return false;
  }
}

function clack(name, when, gainScale = 1) {
  const profile = soundProfiles[name];
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  filter.type = 'lowpass';
  filter.frequency.value = profile.cutoff;
  source.buffer = soundBuffer(name);
  source.playbackRate.value = profile.rate;
  gain.gain.value = profile.gain * gainScale;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(compressor);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  source.start(when);
}

async function play() {
  const plans = reelPlans(targetCards(design));
  if (!plans.length) {
    status.textContent = 'The board already shows that message.';
    return;
  }
  running = true;
  $('design').disabled = $('quick').querySelector('button').disabled = true;
  status.textContent = 'Turning ' + plans.length + ' reels…';
  const sound = await enableSound(design.sound);
  const clock = performance.now() + 50;
  const audioStart = sound ? audio.currentTime + .05 : 0;
  const gainScale = Math.min(1, Math.sqrt(12 / plans.length));

  function draw(timestamp) {
    const elapsed = timestamp - clock;
    let finished = true;
    for (const plan of plans) {
      const { reel, target, sequence, from, count, period, delay } = plan;
      const progress = Math.max(0, (elapsed - delay) / period);
      const completed = Math.min(count, Math.floor(progress));
      if (sound) {
        while (plan.nextSound <= count && delay + plan.nextSound * period <= elapsed + 40) {
          const landing = delay + plan.nextSound * period;
          if (landing >= elapsed - 60 && audio.state === 'running') {
            clack(design.sound, Math.max(audio.currentTime, audioStart + landing / 1000), gainScale);
          }
          plan.nextSound++;
        }
      }
      if (completed === count) {
        reel.current = target;
        paintReel(reel, reel.current);
      } else {
        finished = false;
        const current = sequence[(from + completed) % sequence.length];
        const next = sequence[(from + completed + 1) % sequence.length];
        paintReel(reel, current, next, progress - completed);
      }
    }
    if (!finished) {
      requestAnimationFrame(draw);
      return;
    }
    describeBoard();
    const total = plans.reduce((sum, plan) => sum + plan.count, 0);
    status.textContent = total + (total === 1 ? ' flip completed.' : ' flips completed.')
      + (!sound && design.sound !== 'mute' ? ' Audio unavailable.' : '');
    running = false;
    $('design').disabled = $('quick').querySelector('button').disabled = false;
  }
  requestAnimationFrame(draw);
}

const numbers = ['width', 'height', 'minColumns', 'maxColumns', 'minRows', 'maxRows', 'interval'];
const messageField = fields.namedItem('message');
const gridFields = ['columns', 'rows'];
const applyButton = form.querySelector('.primary');
let messageBeforeEdit = '';
let selectionBeforeEdit = [0, 0];
let loadingSound = false;

function draft() {
  const data = Object.fromEntries(new FormData(form));
  numbers.forEach(name => { data[name] = fields.namedItem(name).valueAsNumber; });
  gridFields.forEach(name => { data[name] = Number(fields.namedItem(name).value); });
  return data;
}

function axisLimits(size, min, max, minCell, maxCell) {
  return [Math.max(min, Math.ceil(size / maxCell)), Math.min(max, Math.floor(size / minCell))];
}

function setGridOptions(field, [min, max], preferred) {
  const valid = Number.isFinite(min) && Number.isFinite(max) && min <= max;
  const first = valid ? String(min) : '';
  const last = valid ? String(max) : '';
  if (field.options[0]?.value !== first || field.options[field.options.length - 1]?.value !== last) {
    const options = valid
      ? Array.from({ length: max - min + 1 }, (_, index) => new Option(min + index))
      : [new Option('No values available', '')];
    field.replaceChildren(...options);
  }
  field.disabled = !valid;
  if (valid) field.value = Math.min(max, Math.max(min, preferred || min));
  return valid;
}

function messageOverflow(text, rows, columns) {
  const lines = messageRows(text);
  return Math.max(0, lines.length - rows)
    + lines.reduce((sum, line) => sum + Math.max(0, line.length - columns), 0);
}

function refreshDesign(preferred = draft(), rejectedEdit = false) {
  const cols = ['width', 'minColumns', 'maxColumns'].every(name => fields.namedItem(name).validity.valid)
    ? axisLimits(preferred.width, preferred.minColumns, preferred.maxColumns, 30, 320) : [NaN, NaN];
  const rows = ['height', 'minRows', 'maxRows'].every(name => fields.namedItem(name).validity.valid)
    ? axisLimits(preferred.height, preferred.minRows, preferred.maxRows, 34, 320) : [NaN, NaN];
  const colsAvailable = setGridOptions(fields.columns, cols, preferred.columns);
  const rowsAvailable = setGridOptions(fields.rows, rows, preferred.rows);
  const compatible = colsAvailable && rowsAvailable;
  $('limits').textContent = compatible
    ? 'At this size: ' + cols.join('–') + ' columns and ' + rows.join('–') + ' rows.'
    : 'Adjust the size or limits so both axes have an available range.';

  const next = draft();
  const fits = compatible && messageOverflow(next.message, next.rows, next.columns) === 0;
  if (compatible) {
    const capacity = next.columns + ' characters per row, ' + next.rows + (next.rows === 1 ? ' row.' : ' rows.');
    $('message-fit').textContent = rejectedEdit ? 'Edit exceeds the grid. ' + capacity
      : fits ? capacity + ' Unused positions display as spaces.'
      : 'The message exceeds the grid. Shorten it or enlarge the grid. ' + capacity;
  } else {
    $('message-fit').textContent = 'Choose a valid grid to set the message limits.';
  }
  applyButton.disabled = loadingSound || !fits || numbers.some(name => !fields.namedItem(name).validity.valid);
  return !applyButton.disabled;
}

$('design').addEventListener('click', () => {
  Object.entries(design).forEach(([name, value]) => {
    if (!gridFields.includes(name)) fields.namedItem(name).value = value;
  });
  messageBeforeEdit = design.message;
  selectionBeforeEdit = [0, 0];
  refreshDesign(design);
  dialog.showModal();
});
$('cancel').addEventListener('click', () => dialog.close());

messageField.addEventListener('beforeinput', event => {
  if (!event.isComposing) selectionBeforeEdit = [messageField.selectionStart, messageField.selectionEnd];
});

function checkMessageEdit() {
  const rows = Number(fields.rows.value);
  const columns = Number(fields.columns.value);
  const rejected = rows > 0 && columns > 0
    && messageOverflow(messageField.value, rows, columns) > messageOverflow(messageBeforeEdit, rows, columns);
  if (rejected) {
    messageField.value = messageBeforeEdit;
    messageField.setSelectionRange(...selectionBeforeEdit);
  } else {
    messageBeforeEdit = messageField.value;
  }
  refreshDesign(draft(), rejected);
}

form.addEventListener('input', event => {
  if (event.target === messageField) {
    if (!event.isComposing) checkMessageEdit();
  } else {
    refreshDesign();
  }
});
messageField.addEventListener('compositionend', checkMessageEdit);

$('sound-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  const feedback = $('sound-status');
  const preview = $('sound-preview');
  loadingSound = true;
  preview.disabled = applyButton.disabled = true;
  try {
    if (file.size > 5_000_000) throw new Error('Choose a file under 5 MB.');
    const decoded = await audioContext().decodeAudioData(await file.arrayBuffer());
    if (decoded.duration > .5) throw new Error('Choose a single clack no longer than 500 ms.');
    uploaded = decoded;
    fields.sound.querySelector('[value=upload]').disabled = false;
    fields.sound.value = 'upload';
    feedback.textContent = 'Uploaded clack ready for this session.';
  } catch (error) {
    feedback.textContent = error.message || 'Could not load the clack.';
  } finally {
    loadingSound = false;
    preview.disabled = false;
    refreshDesign();
  }
});

$('sound-preview').addEventListener('click', async () => {
  const sound = fields.sound.value;
  const enabled = await enableSound(sound);
  if (enabled) clack(sound, audio.currentTime + .02);
  $('sound-status').textContent = enabled ? 'Preview played.'
    : sound === 'mute' ? 'Silent mode selected.' : 'Audio unavailable.';
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (running || !refreshDesign()) return;
  design = draft();
  dialog.close();
  layout(design, true);
  play();
});

$('quick').addEventListener('submit', event => {
  event.preventDefault();
  if (running) return;
  design.message = characters($('quick-message').value.toUpperCase()).slice(0, design.columns).join('');
  play();
});

layout(design);

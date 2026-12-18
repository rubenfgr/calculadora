// Lógica de interfaz de la calculadora: conecta el DOM con el motor (calculator.js),
// gestiona historial, teclado físico, tema y registro del service worker.
import { Calculator } from './calculator.js';

const calc = new Calculator();

// --- Referencias al DOM ---
const displayEl = document.getElementById('display');
const expressionEl = document.getElementById('expression');
const keypad = document.querySelector('.keypad');
const operatorKeys = keypad.querySelectorAll('[data-action="operator"]');

const historyToggle = document.getElementById('history-toggle');
const historyPanel = document.getElementById('history-panel');
const historyClear = document.getElementById('history-clear');
const historyEmpty = document.getElementById('history-empty');
const historyList = document.getElementById('history-list');

const themeToggle = document.getElementById('theme-toggle');

const HISTORY_KEY = 'calc-history';
const THEME_KEY = 'calc-theme';
const HISTORY_MAX = 50;
const THEME_COLORS = { light: '#f5f6fa', dark: '#111318' };
const mobileQuery = window.matchMedia('(max-width: 799.98px)');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

// --- localStorage seguro (puede fallar en modo privado o con la cuota llena) ---
function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    /* sin persistencia: se ignora */
  }
}

// --- Pantalla ---
function render() {
  displayEl.textContent = calc.getDisplay();
  expressionEl.textContent = calc.getExpression();
  const pending = calc.getPendingOperator();
  operatorKeys.forEach((key) => {
    key.classList.toggle('is-active', pending !== null && key.dataset.value === pending);
  });
}

// Ejecuta una acción del teclado (virtual o físico) sobre el motor.
function runAction(action, value) {
  switch (action) {
    case 'digit': calc.inputDigit(value); break;
    case 'decimal': calc.inputDecimal(); break;
    case 'operator': calc.setOperator(value); break;
    case 'equals': {
      const entry = calc.equals();
      if (entry) addToHistory(entry);
      break;
    }
    case 'clear': calc.clear(); break;
    case 'backspace': calc.backspace(); break;
    case 'percent': calc.percent(); break;
    case 'sign': calc.toggleSign(); break;
    default: return;
  }
  render();
}

// Delegación de clics en el teclado virtual.
keypad.addEventListener('click', (event) => {
  const key = event.target.closest('button[data-action]');
  if (!key || !keypad.contains(key)) return;
  runAction(key.dataset.action, key.dataset.value);
});

// --- Historial ---
function isValidEntry(item) {
  return item !== null && typeof item === 'object' &&
    typeof item.expression === 'string' &&
    typeof item.result === 'string' &&
    typeof item.value === 'string';
}

function loadHistory() {
  const raw = storageGet(HISTORY_KEY);
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isValidEntry).slice(0, HISTORY_MAX) : [];
  } catch (e) {
    return [];
  }
}

let history = loadHistory();

function saveHistory() {
  storageSet(HISTORY_KEY, JSON.stringify(history));
}

function addToHistory({ expression, result, value }) {
  const entry = { expression: String(expression), result: String(result), value: String(value) };
  const last = history[0];
  // No duplicar si es idéntica a la última operación.
  if (last && last.expression === entry.expression && last.result === entry.result && last.value === entry.value) {
    return;
  }
  history.unshift(entry);
  if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
  saveHistory();
  renderHistory();
}

// Repinta la lista creando nodos (sin innerHTML con datos).
function renderHistory() {
  historyList.replaceChildren();
  for (const item of history) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history__item';
    btn.dataset.value = item.value;

    const expr = document.createElement('span');
    expr.className = 'history__expr';
    expr.textContent = `${item.expression} =`;

    const res = document.createElement('span');
    res.className = 'history__result';
    res.textContent = item.result;

    btn.append(expr, res);
    li.append(btn);
    historyList.append(li);
  }
  historyEmpty.hidden = history.length > 0;
}

function isHistoryOpen() {
  return !historyPanel.hidden;
}

function setHistoryOpen(open) {
  historyPanel.hidden = !open;
  historyToggle.setAttribute('aria-expanded', String(open));
  historyToggle.setAttribute('aria-label', open ? 'Ocultar historial' : 'Mostrar historial');
}

historyToggle.addEventListener('click', () => setHistoryOpen(!isHistoryOpen()));

historyList.addEventListener('click', (event) => {
  const item = event.target.closest('.history__item');
  if (!item) return;
  calc.setValue(item.dataset.value);
  render();
  // En móvil el panel tapa la calculadora: se cierra tras elegir.
  if (mobileQuery.matches) {
    setHistoryOpen(false);
    historyToggle.focus();
  }
});

// En móvil el panel es una hoja superpuesta: tocar fuera de ella la cierra.
// Se escucha en fase de captura para que ese toque no pulse además una tecla de la calculadora.
document.addEventListener('click', (event) => {
  if (!mobileQuery.matches || !isHistoryOpen()) return;
  if (historyPanel.contains(event.target) || historyToggle.contains(event.target)) return;
  event.stopPropagation();
  event.preventDefault();
  setHistoryOpen(false);
}, true);

historyClear.addEventListener('click', () => {
  history = [];
  saveHistory();
  renderHistory();
});

// --- Teclado físico ---
// Traduce una tecla a [acción, valor] o null si no se gestiona.
function mapKey(key) {
  if (/^[0-9]$/.test(key)) return ['digit', key];
  switch (key) {
    case '.': case ',': return ['decimal'];
    case '+': case '-': case '*': case '/': return ['operator', key];
    case 'x': case 'X': return ['operator', '*'];
    case 'Enter': case '=': return ['equals'];
    case 'Backspace': return ['backspace'];
    case 'Escape': case 'Delete': return ['clear'];
    case '%': return ['percent'];
    case 'F9': return ['sign'];
    default: return null;
  }
}

// Resalta brevemente el botón equivalente a la tecla pulsada.
function flashKey(action, value) {
  const selector = value !== undefined
    ? `button[data-action="${action}"][data-value="${value}"]`
    : `button[data-action="${action}"]`;
  const btn = keypad.querySelector(selector);
  if (!btn) return;
  btn.classList.add('is-pressed');
  clearTimeout(btn._pressTimer);
  btn._pressTimer = setTimeout(() => btn.classList.remove('is-pressed'), 120);
}

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

  // Escape cierra primero el historial si está abierto.
  if (event.key === 'Escape' && isHistoryOpen()) {
    event.preventDefault();
    setHistoryOpen(false);
    historyToggle.focus();
    return;
  }

  const mapped = mapKey(event.key);
  if (!mapped) return;
  // preventDefault también evita que Enter active el botón enfocado además de calcular.
  event.preventDefault();
  const [action, value] = mapped;
  flashKey(action, value);
  runAction(action, value);
});

// --- Tema claro/oscuro ---
function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return darkQuery.matches ? 'dark' : 'light';
}

// Deja una sola <meta name="theme-color"> con el color de fondo del tema.
function updateThemeColor(theme) {
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = THEME_COLORS[theme];
  document.head.append(meta);
}

function updateThemeLabel(theme) {
  themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  updateThemeColor(theme);
  updateThemeLabel(theme);
}

themeToggle.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  storageSet(THEME_KEY, next);
  applyTheme(next);
});

// Estado inicial del tema: si hay preferencia guardada, sincroniza el meta; si no, solo la etiqueta
// (y se actualiza si cambia la preferencia del sistema).
if (document.documentElement.dataset.theme) {
  applyTheme(currentTheme());
} else {
  updateThemeLabel(currentTheme());
  darkQuery.addEventListener?.('change', () => {
    if (!document.documentElement.dataset.theme) updateThemeLabel(currentTheme());
  });
}

// --- Inicio ---
render();
renderHistory();

// --- Service worker (requiere HTTPS o localhost) ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('No se pudo registrar el service worker:', err);
    });
  });
}

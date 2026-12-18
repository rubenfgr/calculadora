// Motor de la calculadora: módulo ES puro, sin DOM ni dependencias.
// Formato es-ES hecho a mano (miles con '.', decimales con ',') para que sea determinista.

const MAX_DIGITS = 15;
const SIG_DIGITS = 12;
const SYMBOLS = { '+': '+', '-': '\u2212', '*': '\u00d7', '/': '\u00f7' };

/** Redondea a 12 cifras significativas y normaliza -0 a 0. */
function round(x) {
  if (!Number.isFinite(x)) return x;
  const r = Number(x.toPrecision(SIG_DIGITS));
  return r === 0 ? 0 : r;
}

/** Descompone |x| (finito, != 0) en dígitos significativos sin ceros finales y exponente decimal. */
function decompose(x) {
  const [mant, exp] = Math.abs(x).toExponential(SIG_DIGITS - 1).split('e');
  const digits = mant.replace('.', '').replace(/0+$/, '') || '0';
  return { digits, exp: Number(exp) };
}

/** Número (ya redondeado) → cadena decimal cruda sin notación exponencial, con '.' decimal. */
function toPlain(x) {
  if (x === 0) return '0';
  const sign = x < 0 ? '-' : '';
  const { digits, exp } = decompose(x);
  let out;
  if (exp >= 0) {
    const intPart = digits.slice(0, exp + 1).padEnd(exp + 1, '0');
    const frac = digits.slice(exp + 1);
    out = frac ? `${intPart}.${frac}` : intPart;
  } else {
    out = `0.${'0'.repeat(-exp - 1)}${digits}`;
  }
  return sign + out;
}

function isExponentialRange(x) {
  const a = Math.abs(x);
  return a >= 1e15 || (a > 0 && a < 1e-9);
}

function groupThousands(intDigits) {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Formatea una cadena cruda ('-1234.50', '0.') respetando lo escrito. */
function formatEntry(entry) {
  const neg = entry.startsWith('-');
  const body = neg ? entry.slice(1) : entry;
  const dot = body.indexOf('.');
  const intPart = dot === -1 ? body : body.slice(0, dot);
  const frac = dot === -1 ? null : body.slice(dot + 1);
  return (neg ? '-' : '') + groupThousands(intPart || '0') + (frac === null ? '' : ',' + frac);
}

/**
 * Formatea un número crudo ('1234.5' o 1234.5) en es-ES: '1.234,5'.
 * Redondea a 12 cifras significativas; |x| ≥ 1e15 o 0 < |x| < 1e-9 → exponencial ('1,23e+20').
 */
export function formatNumber(raw) {
  const n = round(typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.')));
  if (!Number.isFinite(n) || (typeof raw === 'string' && raw.trim() === '')) return 'Error';
  if (isExponentialRange(n)) {
    const sign = n < 0 ? '-' : '';
    const { digits, exp } = decompose(n);
    const mant = digits.length > 1 ? `${digits[0]},${digits.slice(1)}` : digits;
    return `${sign}${mant}e${exp >= 0 ? '+' : '-'}${Math.abs(exp)}`;
  }
  return formatEntry(toPlain(n));
}

function countDigits(entry) {
  return entry.replace(/[^0-9]/g, '').length;
}

function compute(a, op, b) {
  switch (op) {
    case '+': return round(a + b);
    case '-': return round(a - b);
    case '*': return round(a * b);
    case '/': return b === 0 ? NaN : round(a / b);
    default: return NaN;
  }
}

export class Calculator {
  constructor() {
    this.clear();
  }

  clear() {
    this.entry = null;        // texto que el usuario está escribiendo (crudo, '.' decimal) o null
    this.result = 0;          // valor mostrado cuando no se está escribiendo
    this.acc = null;          // operando izquierdo acumulado
    this.op = null;           // operador pendiente
    this.waiting = false;     // true justo tras pulsar un operador (aún no hay 2º operando)
    this.lastOp = null;       // para repetir con '='
    this.lastOperand = null;
    this.error = false;
    this.expression = '';
  }

  /** Valor numérico actual (lo que se ve en pantalla). */
  _current() {
    return this.entry !== null ? round(Number(this.entry)) : this.result;
  }

  _setError(expression = '') {
    this.clear();
    this.error = true;
    this.expression = expression;
  }

  /** Prepara el inicio de una nueva entrada (tras resultado, operador o error). */
  _beginEntry() {
    if (this.error) this.clear();
    if (this.entry !== null) return;
    if (this.op === null) this.expression = '';
    this.waiting = false;
  }

  inputDigit(d) {
    d = String(d);
    if (!/^[0-9]$/.test(d)) return;
    this._beginEntry();
    if (this.entry === null) {
      this.entry = d;
      return;
    }
    if (countDigits(this.entry) >= MAX_DIGITS) return;
    if (this.entry === '0') this.entry = d;
    else if (this.entry === '-0') this.entry = '-' + d;
    else this.entry += d;
  }

  inputDecimal() {
    this._beginEntry();
    if (this.entry === null) this.entry = '0.';
    else if (!this.entry.includes('.')) this.entry += '.';
  }

  setOperator(op) {
    if (this.error || !(op in SYMBOLS)) return;
    if (this.op !== null && this.waiting) {
      this.op = op; // operador doble: reemplaza el anterior
    } else {
      let value = this._current();
      if (this.op !== null) {
        value = compute(this.acc, this.op, value);
        if (!Number.isFinite(value)) {
          this._setError();
          return;
        }
      }
      this.acc = value;
      this.op = op;
    }
    this.result = this.acc;
    this.entry = null;
    this.waiting = true;
    this.expression = `${formatNumber(this.acc)} ${SYMBOLS[this.op]}`;
  }

  equals() {
    if (this.error) return null;
    let a, op, b;
    if (this.op !== null) {
      a = this.acc;
      op = this.op;
      b = this.waiting ? this.acc : this._current(); // "2 + =" → 2 + 2
    } else if (this.lastOp !== null) {
      a = this._current();
      op = this.lastOp;
      b = this.lastOperand;
    } else {
      return null;
    }
    const expression = `${formatNumber(a)} ${SYMBOLS[op]} ${formatNumber(b)}`;
    const value = compute(a, op, b);
    if (!Number.isFinite(value)) {
      this._setError(`${expression} =`);
      return null;
    }
    this.lastOp = op;
    this.lastOperand = b;
    this.acc = null;
    this.op = null;
    this.waiting = false;
    this.entry = null;
    this.result = value;
    this.expression = `${expression} =`;
    return { expression, result: formatNumber(value), value: toPlain(value) };
  }

  percent() {
    if (this.error) return;
    let value;
    if (this.op === '+' || this.op === '-') {
      const b = this.waiting ? this.acc : this._current();
      value = round((this.acc * b) / 100);
    } else {
      const x = this.op !== null && this.waiting ? this.acc : this._current();
      value = round(x / 100);
    }
    if (this.op === null) this.expression = '';
    this.entry = null;
    this.result = value;
    this.waiting = false;
  }

  toggleSign() {
    if (this.error) return;
    if (this.op !== null && this.waiting) {
      this.entry = '-0';
      this.waiting = false;
    } else if (this.entry !== null) {
      this.entry = this.entry.startsWith('-') ? this.entry.slice(1) : '-' + this.entry;
    } else {
      this.result = this.result === 0 ? 0 : -this.result;
      if (this.op === null) this.expression = '';
    }
  }

  backspace() {
    if (this.error) {
      this.clear();
      return;
    }
    if (this.entry === null) return; // sobre un resultado no hace nada
    let e = this.entry.slice(0, -1);
    if (e === '' || e === '-') e = '0';
    this.entry = e;
  }

  setValue(raw) {
    const n = round(typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.')));
    if (!Number.isFinite(n) || String(raw).trim() === '') return;
    if (this.error) this.clear();
    if (this.op === null) this.expression = '';
    this.waiting = false;
    if (isExponentialRange(n)) {
      this.entry = null;
      this.result = n;
    } else {
      this.entry = toPlain(n);
    }
  }

  getDisplay() {
    if (this.error) return 'Error';
    return this.entry !== null ? formatEntry(this.entry) : formatNumber(this.result);
  }

  getExpression() {
    return this.expression;
  }

  getPendingOperator() {
    return this.op !== null && this.waiting ? this.op : null;
  }
}

// Tests del motor de la calculadora. Ejecutar: node tests/calculator.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Sin package.json, Node 16 trataría js/calculator.js como CommonJS. Se importa el código
// fuente como módulo ES mediante una URL data: para no añadir archivos al proyecto.
const source = readFileSync(new URL('../js/calculator.js', import.meta.url), 'utf8');
const { Calculator, formatNumber } = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
);

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures.push({ name, err });
    console.log(`  FAIL ${name}\n       ${err.message.split('\n').join('\n       ')}`);
  }
}

/** Ejecuta una secuencia de teclas: dígitos, '.', ',', + - * /, '=', '%', '±', '<' (borrar), 'C'. */
function press(calc, keys) {
  let last = null;
  for (const k of keys) {
    if (/[0-9]/.test(k)) calc.inputDigit(k);
    else if (k === '.' || k === ',') calc.inputDecimal();
    else if ('+-*/'.includes(k)) calc.setOperator(k);
    else if (k === '=') last = calc.equals();
    else if (k === '%') calc.percent();
    else if (k === '±') calc.toggleSign();
    else if (k === '<') calc.backspace();
    else if (k === 'C') calc.clear();
    else if (k === ' ') continue;
    else throw new Error(`Tecla desconocida: ${k}`);
  }
  return last;
}

function run(keys) {
  const c = new Calculator();
  const last = press(c, keys);
  return { c, last, display: c.getDisplay(), expr: c.getExpression() };
}

console.log('formatNumber');
test('enteros y decimales es-ES', () => {
  assert.equal(formatNumber('1234.5'), '1.234,5');
  assert.equal(formatNumber('0'), '0');
  assert.equal(formatNumber('-0'), '0');
  assert.equal(formatNumber('999'), '999');
  assert.equal(formatNumber('1000'), '1.000');
  assert.equal(formatNumber('1234567.891'), '1.234.567,891');
  assert.equal(formatNumber('-1234567'), '-1.234.567');
  assert.equal(formatNumber(0.5), '0,5');
});
test('redondeo a 12 cifras significativas', () => {
  assert.equal(formatNumber(0.1 + 0.2), '0,3');
  assert.equal(formatNumber(1 / 3), '0,333333333333');
  assert.equal(formatNumber(2 / 3), '0,666666666667');
  assert.equal(formatNumber('123456789012345'), '123.456.789.012.000');
});
test('notación exponencial', () => {
  assert.equal(formatNumber('1.23e20'), '1,23e+20');
  assert.equal(formatNumber(1e15), '1e+15');
  assert.equal(formatNumber(-1e15), '-1e+15');
  assert.equal(formatNumber('999999999999999'), '1e+15'); // redondeado a 12 cifras
  assert.equal(formatNumber(1.5e-10), '1,5e-10');
  assert.equal(formatNumber(1e-9), '0,000000001');
  assert.equal(formatNumber(1.234e-7), '0,0000001234');
  assert.equal(formatNumber(1e14), '100.000.000.000.000');
});
test('valores no válidos → Error', () => {
  assert.equal(formatNumber('abc'), 'Error');
  assert.equal(formatNumber(Infinity), 'Error');
  assert.equal(formatNumber(NaN), 'Error');
});

console.log('Entrada');
test('estado inicial', () => {
  const c = new Calculator();
  assert.equal(c.getDisplay(), '0');
  assert.equal(c.getExpression(), '');
  assert.equal(c.getPendingOperator(), null);
  assert.equal(c.equals(), null);
});
test('ceros a la izquierda', () => {
  assert.equal(run('007').display, '7');
  assert.equal(run('000').display, '0');
  assert.equal(run('0,05').display, '0,05');
});
test('separador decimal', () => {
  assert.equal(run(',').display, '0,');
  assert.equal(run('1,').display, '1,');
  assert.equal(run('1,50').display, '1,50');
  assert.equal(run('1,5,2').display, '1,52');
  assert.equal(run('1+,').display, '0,');
});
test('agrupación de miles mientras se escribe', () => {
  assert.equal(run('1234').display, '1.234');
  assert.equal(run('1234567,890').display, '1.234.567,890');
  assert.equal(run('1234567±').display, '-1.234.567');
});
test('límite de 15 dígitos', () => {
  assert.equal(run('1234567890123456789').display, '123.456.789.012.345');
  assert.equal(run('12345678901234,56').display, '12.345.678.901.234,5');
  assert.equal(run('123456789012345±').display, '-123.456.789.012.345');
});
test('backspace', () => {
  assert.equal(run('123<').display, '12');
  assert.equal(run('1<').display, '0');
  assert.equal(run('1<<<').display, '0');
  assert.equal(run('1,5<').display, '1,');
  assert.equal(run('1,5<<').display, '1');
  assert.equal(run('5±<').display, '0');
  assert.equal(run('12±<').display, '-1');
});
test('backspace sobre un resultado no hace nada', () => {
  const r = run('12+3=<');
  assert.equal(r.display, '15');
  assert.equal(r.expr, '12 + 3 =');
});

console.log('Operaciones');
test('cuatro operaciones y expresión', () => {
  let r = run('12+3=');
  assert.equal(r.display, '15');
  assert.equal(r.expr, '12 + 3 =');
  assert.deepEqual(r.last, { expression: '12 + 3', result: '15', value: '15' });
  r = run('10-4=');
  assert.equal(r.display, '6');
  assert.equal(r.expr, '10 \u2212 4 =');
  r = run('6*7=');
  assert.equal(r.display, '42');
  assert.equal(r.expr, '6 \u00d7 7 =');
  r = run('7/2=');
  assert.equal(r.display, '3,5');
  assert.equal(r.expr, '7 \u00f7 2 =');
  assert.deepEqual(r.last, { expression: '7 \u00f7 2', result: '3,5', value: '3.5' });
});
test('0,1 + 0,2 = 0,3', () => {
  const r = run('0,1+0,2=');
  assert.equal(r.display, '0,3');
  assert.equal(r.last.value, '0.3');
  assert.equal(r.expr, '0,1 + 0,2 =');
});
test('expresión con operador pendiente', () => {
  const r = run('12+');
  assert.equal(r.expr, '12 +');
  assert.equal(r.display, '12');
  assert.equal(r.c.getPendingOperator(), '+');
  r.c.inputDigit('3');
  assert.equal(r.c.getPendingOperator(), null);
  assert.equal(r.c.getExpression(), '12 +');
  assert.equal(r.c.getDisplay(), '3');
});
test('cálculo encadenado sin precedencia', () => {
  let r = run('2+3*4=');
  assert.equal(r.display, '20');
  assert.equal(r.expr, '5 \u00d7 4 =');
  r = run('2+3*');
  assert.equal(r.display, '5');
  assert.equal(r.expr, '5 \u00d7');
  r = run('10-2-3=');
  assert.equal(r.display, '5');
});
test('operador doble reemplaza el anterior', () => {
  const r = run('5+-*');
  assert.equal(r.expr, '5 \u00d7');
  assert.equal(r.c.getPendingOperator(), '*');
  r.c.inputDigit('3');
  assert.equal(r.c.equals().result, '15');
});
test('= repetido repite la última operación', () => {
  let r = run('2+3==');
  assert.equal(r.display, '8');
  assert.equal(r.expr, '5 + 3 =');
  assert.deepEqual(r.last, { expression: '5 + 3', result: '8', value: '8' });
  r = run('2+3===');
  assert.equal(r.display, '11');
  r = run('100/2==');
  assert.equal(r.display, '25');
});
test('= sin segundo operando usa el primero (2 + = → 4)', () => {
  assert.equal(run('2+=').display, '4');
});
test('= sin nada que calcular devuelve null', () => {
  const c = new Calculator();
  c.inputDigit('5');
  assert.equal(c.equals(), null);
  assert.equal(c.getDisplay(), '5');
});
test('escribir tras un resultado empieza de nuevo', () => {
  const r = run('2+3=7');
  assert.equal(r.display, '7');
  assert.equal(r.expr, '');
  assert.equal(run('2+3=,').display, '0,');
});
test('operador tras un resultado continúa con él', () => {
  const r = run('2+3=*2');
  assert.equal(r.expr, '5 \u00d7');
  assert.equal(r.c.equals().result, '10');
});
test('números negativos y resultados decimales', () => {
  assert.equal(run('3-5=').display, '-2');
  assert.equal(run('1/3=').display, '0,333333333333');
  assert.equal(run('1/3=').last.value, '0.333333333333');
  assert.equal(run('1,5*1,5=').display, '2,25');
});

console.log('División por cero');
test('división por cero → Error', () => {
  const r = run('5/0=');
  assert.equal(r.display, 'Error');
  assert.equal(r.last, null);
  assert.equal(r.expr, '5 \u00f7 0 =');
  assert.equal(r.c.getPendingOperator(), null);
});
test('división por cero en cadena → Error', () => {
  const r = run('5/0+');
  assert.equal(r.display, 'Error');
  assert.equal(r.c.getPendingOperator(), null);
});
test('recuperación tras Error', () => {
  let r = run('5/0=7');
  assert.equal(r.display, '7');
  assert.equal(r.expr, '');
  r.c.setOperator('+');
  r.c.inputDigit('1');
  assert.equal(r.c.equals().result, '8');
  r = run('5/0=,5');
  assert.equal(r.display, '0,5');
  r = run('5/0=C');
  assert.equal(r.display, '0');
  assert.equal(r.expr, '');
});
test('con Error, operadores, %, ± y = se ignoran', () => {
  const r = run('5/0=+%±');
  assert.equal(r.display, 'Error');
  assert.equal(r.c.equals(), null);
  assert.equal(r.c.getDisplay(), 'Error');
});
test('0 ÷ 0 → Error', () => {
  assert.equal(run('0/0=').display, 'Error');
});

console.log('Porcentaje');
test('% sin operador pendiente: x/100', () => {
  assert.equal(run('50%').display, '0,5');
  assert.equal(run('5%').display, '0,05');
});
test('% con + o − pendiente: a ± a·b/100', () => {
  let r = run('200+10%');
  assert.equal(r.display, '20');
  assert.equal(r.c.equals().result, '220');
  r = run('200-10%=');
  assert.equal(r.display, '180');
  assert.equal(r.expr, '200 \u2212 20 =');
});
test('% con × o ÷ pendiente: b/100', () => {
  assert.equal(run('200*10%=').display, '20');
  assert.equal(run('50/50%=').display, '100');
});
test('% sobre un resultado', () => {
  const r = run('2+3=%');
  assert.equal(r.display, '0,05');
  assert.equal(r.expr, '');
});
test('tras % un dígito empieza un número nuevo', () => {
  assert.equal(run('50%7').display, '7');
  assert.equal(run('50%<').display, '0,5');
});

console.log('Cambio de signo');
test('± durante la entrada', () => {
  assert.equal(run('5±').display, '-5');
  assert.equal(run('5±±').display, '5');
  assert.equal(run('1,5±').display, '-1,5');
  assert.equal(run('5±3').display, '-53');
});
test('± sobre cero y entrada vacía', () => {
  assert.equal(run('±').display, '0');
  assert.equal(run('±5').display, '5');
  assert.equal(run('0±').display, '-0');
  assert.equal(run('0±5').display, '-5');
});
test('± tras un operador empieza un número negativo', () => {
  const r = run('5*±3');
  assert.equal(r.display, '-3');
  assert.equal(r.c.equals().result, '-15');
});
test('± sobre un resultado', () => {
  const r = run('2+3=±');
  assert.equal(r.display, '-5');
  r.c.setOperator('+');
  r.c.inputDigit('1');
  assert.equal(r.c.equals().result, '-4');
});

console.log('setValue');
test('carga un valor crudo como entrada actual', () => {
  const c = new Calculator();
  c.setValue('1234.5');
  assert.equal(c.getDisplay(), '1.234,5');
  c.setOperator('*');
  c.inputDigit('2');
  assert.deepEqual(c.equals(), { expression: '1.234,5 \u00d7 2', result: '2.469', value: '2469' });
});
test('setValue como segundo operando', () => {
  const c = new Calculator();
  press(c, '10+');
  c.setValue('2.5');
  assert.equal(c.getPendingOperator(), null);
  assert.equal(c.getDisplay(), '2,5');
  assert.equal(c.equals().result, '12,5');
});
test('setValue tras un resultado limpia la expresión; se puede seguir editando', () => {
  const c = new Calculator();
  press(c, '2+3=');
  c.setValue('-42');
  assert.equal(c.getExpression(), '');
  assert.equal(c.getDisplay(), '-42');
  c.backspace();
  assert.equal(c.getDisplay(), '-4');
});
test('setValue con número enorme o inválido', () => {
  const c = new Calculator();
  c.setValue('1.23e20');
  assert.equal(c.getDisplay(), '1,23e+20');
  c.setValue('abc');
  assert.equal(c.getDisplay(), '1,23e+20');
  c.setValue('');
  assert.equal(c.getDisplay(), '1,23e+20');
});
test('setValue recupera de Error', () => {
  const c = new Calculator();
  press(c, '1/0=');
  c.setValue('3');
  assert.equal(c.getDisplay(), '3');
});

console.log('Números enormes y diminutos');
test('resultado enorme en exponencial', () => {
  let r = run('999999999999999*999999999999999=');
  assert.equal(r.display, '1e+30');
  r = run('123456789*1000000000=');
  assert.equal(r.display, '1,23456789e+17');
  assert.equal(r.last.value, '123456789000000000');
});
test('resultado diminuto en exponencial', () => {
  const r = run('1/1000000000=/1000=');
  assert.equal(r.display, '1e-12');
});
test('desbordamiento → Error', () => {
  const c = new Calculator();
  c.setValue('1e200');
  c.setOperator('*');
  c.setValue('1e200');
  assert.equal(c.equals(), null);
  assert.equal(c.getDisplay(), 'Error');
});

console.log('clear');
test('clear reinicia todo (incluida la repetición con =)', () => {
  const c = new Calculator();
  press(c, '2+3=C');
  assert.equal(c.getDisplay(), '0');
  assert.equal(c.getExpression(), '');
  assert.equal(c.getPendingOperator(), null);
  assert.equal(c.equals(), null);
});

const total = passed + failures.length;
console.log(`\n${passed}/${total} tests pasan${failures.length ? `, ${failures.length} fallan` : ''}.`);
if (failures.length) process.exit(1);

// tests/xlsx.test.js: core/xlsx.js: CRC-32, a stored zip our reader (core/zip.js) reads back, workbook parts, cells (text, numbers, bold, escaping).
'use strict';
const assert = require('assert');

test('xlsx: crc32 check value; zip reads back with core/zip.js', () => {
  assert.strictEqual(MM.xlsx.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = MM.xlsx.zip([{ name: 'a.txt', data: 'Žluťoučký kůň' }, { name: 'b/c.xml', data: '<x/>' }]);
  const e = MM.zip.entries(z);
  assert.deepStrictEqual(e.map(f => [f.name, f.method]), [['a.txt', 0], ['b/c.xml', 0]]);
  assert.strictEqual(new TextDecoder().decode(e[0].data), 'Žluťoučký kůň');
});

test('xlsx: workbook with two sheets, bold cells, numbers, escaped text, clean sheet names', () => {
  const bytes = MM.xlsx.build([
    { name: 'By board', rows: [[{ v: 'Board', bold: true }, 'Black'], [1, 'Novák <Jan> & "Petr"'], [], [27, '']], widths: [7, 26] },
    { name: 'a/b:c?' + 'x'.repeat(40), rows: [['ok']] }
  ]);
  const files = Object.fromEntries(MM.zip.entries(bytes).map(f => [f.name, new TextDecoder().decode(f.data)]));
  assert.deepStrictEqual(Object.keys(files).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
  const s1 = files['xl/worksheets/sheet1.xml'];
  assert.ok(s1.includes('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Board</t></is></c>'));
  assert.ok(s1.includes('<c r="A2"><v>1</v></c>'));
  assert.ok(s1.includes('Novák &lt;Jan&gt; &amp; &quot;Petr&quot;'));
  assert.ok(s1.includes('<row r="3"></row>') && s1.includes('<c r="A4"><v>27</v></c>') && !s1.includes('r="B4"'));
  assert.ok(s1.includes('<col min="2" max="2" width="26" customWidth="1"/>'));
  const wb = files['xl/workbook.xml'];
  assert.ok(wb.includes('name="By board"') && /name="a b c x{25}"/.test(wb));
});

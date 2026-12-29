const fs = require('fs');
const { Document, Packer, Paragraph, TextRun, AlignmentType, LevelFormat, BorderStyle } = require('docx');
const c = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = process.argv[3];
const FONT = 'Arial';
const r = (text, o = {}) => new TextRun({ text, font: FONT, size: 20, ...o });
const kids = [];

kids.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [r(c.name, { bold: true, size: 34 })] }));
if (c.headline)
  kids.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40 }, children: [r(c.headline, { size: 21 })] }));
for (const line of c.contact) kids.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [r(line, { size: 19 })] }));

for (const [title, items] of c.sections) {
  kids.push(
    new Paragraph({
      heading: 'Heading1',
      keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '444444', space: 1 } },
      children: [r(title, { bold: true, size: 22 })],
    }),
  );
  for (const it of items) {
    const k = it[0];
    if (k === 'p') kids.push(new Paragraph({ spacing: { before: 60 }, children: [r(it[1])] }));
    else if (k === 'job' || k === 'proj') {
      kids.push(new Paragraph({ keepNext: true, spacing: { before: 120 }, children: [r(it[1], { bold: true, size: 21 })] }));
      const sub = k === 'job' ? [it[2], it[3]].filter(Boolean).join(' | ') : it[2] || '';
      if (sub) kids.push(new Paragraph({ keepNext: true, children: [r(sub, { italics: k === 'proj' })] }));
    } else if (k === 'edu') {
      const resto = [it[2], it[3]].filter(Boolean).join(' | ');
      kids.push(new Paragraph({ spacing: { before: 30 }, children: [r(it[1], { bold: true }), ...(resto ? [r(` | ${resto}`)] : [])] }));
    } else if (k === 'b')
      kids.push(new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { before: 30 }, children: [r(it[1])] }));
    else if (k === 'kv') kids.push(new Paragraph({ spacing: { before: 30 }, children: [r(it[1] + ': ', { bold: true }), r(it[2])] }));
  }
}

const doc = new Document({
  creator: c.name,
  title: `${c.name} - CV`,
  subject: c.lang === 'en' ? 'Resume' : 'Currículum Vitae',
  keywords: c.keywords,
  styles: {
    default: { document: { run: { font: FONT, size: 20 } } },
    paragraphStyles: [
      {
        id: 'Heading1',
        name: 'Heading 1',
        basedOn: 'Normal',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT, size: 22, bold: true, color: '000000' },
        paragraph: { spacing: { before: 200, after: 60 }, keepNext: true, outlineLevel: 0 },
      },
    ],
  },
  numbering: {
    config: [
      {
        reference: 'bul',
        levels: [
          {
            level: 0,
            format: LevelFormat.BULLET,
            text: '•',
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 340, hanging: 220 } } },
          },
        ],
      },
    ],
  },
  sections: [
    {
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 1020, right: 1020 } } },
      children: kids,
    },
  ],
});
Packer.toBuffer(doc).then(b => {
  fs.writeFileSync(out, b);
  console.log('DOCX OK: ' + out);
});

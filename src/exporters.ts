/* Turns a form into JSON or a standalone React component. */
import { HINTS, PATTERNS, requiredMessage, type Condition, type Field, type Form } from './form';

const words = (s: string) => s.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const pascal = (s: string) => words(s).map(w => w[0].toUpperCase() + (w === w.toUpperCase() ? w.slice(1).toLowerCase() : w.slice(1))).join('');

/** A unique, code-safe name for every field: "Annual income (₹)" becomes annualIncome. */
export function keysFor(form: Form): Record<string, string> {
  const used = new Set<string>(), out: Record<string, string> = {};
  form.fields.forEach((f, i) => {
    let base = pascal(words(f.label).slice(0, 5).join(' ')); if (!/^[A-Za-z]/.test(base)) base = 'Field' + (base || i + 1);
    base = base[0].toLowerCase() + base.slice(1);
    let key = base; for (let n = 2; used.has(key.toLowerCase()); n++) key = base + n;
    used.add(key.toLowerCase()); out[f.id] = key;
  });
  return out;
}
export function componentName(form: Form): string { const n = pascal(form.title).replace(/^\d+/, ''); return (n.replace(/Form$/, '') || 'My') + 'Form'; }

export function toJson(form: Form): string {
  const key = keysFor(form), rule = (c: Condition) => ({ field: key[c.field], [c.op]: c.op === 'filled' ? true : form.fields.find(f => f.id === c.field)?.type === 'number' ? Number(c.value) : c.value });
  return JSON.stringify({
    title: form.title,
    fields: form.fields.map(f => ({
      key: key[f.id], label: f.label, type: f.type,
      ...(f.type === 'choice' && { options: f.options }), ...(f.type === 'text' && f.format !== 'any' && { format: f.format }),
      ...(f.type === 'number' && f.min !== '' && { min: Number(f.min) }), ...(f.type === 'number' && f.max !== '' && { max: Number(f.max) }),
      ...(typeof f.required === 'object' ? { requiredWhen: rule(f.required) } : { required: f.required }),
      ...(f.show && { showWhen: rule(f.show) }),
    })),
  }, null, 2);
}

const str = (s: string) => "'" + JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'") + "'";
const jsx = (s: string) => (/[{}<>&\\]|^\s|\s$/.test(s) || !s ? `{${str(s)}}` : s);

export function toReact(form: Form): string {
  const key = keysFor(form), name = componentName(form), field = (id: string) => form.fields.find(f => f.id === id)!;
  const showName = (f: Field) => 'show' + key[f.id][0].toUpperCase() + key[f.id].slice(1);
  const filled = (f: Field) => { const v = `values.${key[f.id]}`; return f.type === 'checkbox' ? v : f.type === 'file' ? `${v} !== null` : `${v}.trim() !== ''`; };
  const test = (c: Condition): string => {
    const s = field(c.field), v = `values.${key[s.id]}`, num = s.type === 'number', parts = s.show ? [showName(s)] : [];
    if (c.op !== 'filled' && c.op !== 'isNot' && c.value === '' && s.type !== 'choice' && s.type !== 'text') return 'false';
    const compare = { filled: '', is: num ? `Number(${v}) === ${Number(c.value)}` : `${v} === ${str(c.value)}`, isNot: `${v} !== ${str(c.value)}`, gt: num ? `Number(${v}) > ${Number(c.value)}` : `${v} > ${str(c.value)}`, lt: num ? `Number(${v}) < ${Number(c.value)}` : `${v} < ${str(c.value)}` }[c.op];
    return [...parts, filled(s), ...(compare ? [compare] : [])].join(' && ');
  };
  // a rule's source must be worked out before the field that uses it
  const ordered: Field[] = [], visit = (f: Field) => { if (ordered.includes(f)) return; if (f.show) visit(field(f.show.field)); ordered.push(f); };
  form.fields.forEach(visit);

  const checks = form.fields.map(f => {
    const v = `values.${key[f.id]}`, set = `next.${key[f.id]} = `, lines: string[] = [], out: string[] = [];
    const req = f.required === true ? '' : typeof f.required === 'object' ? test(f.required) : null;
    if (req !== null) lines.push(`if (${req ? `(${req}) && ` : ''}!(${filled(f)})) ${set}${str(requiredMessage(f))};`);
    const pattern = f.type === 'email' || f.type === 'phone' ? f.type : f.type === 'text' && f.format !== 'any' ? f.format : null;
    if (pattern) lines.push(`if (${filled(f)} && !${PATTERNS[pattern]}.test(${v}.trim())) ${set}${str(HINTS[pattern])};`);
    if (f.type === 'number') {
      if (f.min !== '') lines.push(`if (${filled(f)} && Number(${v}) < ${Number(f.min)}) ${set}${str(`Enter ${f.min} or more`)};`);
      if (f.max !== '') lines.push(`if (${filled(f)} && Number(${v}) > ${Number(f.max)}) ${set}${str(`Enter ${f.max} or less`)};`);
    }
    if (!lines.length) return '';
    if (f.show) { out.push(`    if (${showName(f)}) {`, ...lines.map(l => '      ' + l), '    }'); } else out.push(...lines.map(l => '    ' + l));
    return out.join('\n');
  }).filter(Boolean).join('\n');

  const inputs = form.fields.map(f => {
    const k = key[f.id], pad = f.show ? '        ' : '      ', aria = `aria-invalid={!!errors.${k}} aria-describedby={errors.${k} ? '${k}-error' : undefined}`;
    const label = `<label htmlFor="${k}">${jsx(f.label)}</label>`, change = `onChange={e => set('${k}', e.target.value)}`;
    const type = { text: 'text', email: 'email', phone: 'tel', number: 'number', date: 'date' } as Record<string, string>;
    const body = f.type === 'checkbox' ? [`<input id="${k}" type="checkbox" checked={values.${k}} onChange={e => set('${k}', e.target.checked)} ${aria} />`, label]
      : f.type === 'file' ? [label, `<input id="${k}" type="file" onChange={e => set('${k}', e.target.files?.[0] ?? null)} ${aria} />`]
      : f.type === 'choice' ? [label, `<select id="${k}" value={values.${k}} ${change} ${aria}>`, '  <option value="">Choose one</option>', ...f.options.map(o => `  <option value={${str(o)}}>${jsx(o)}</option>`), '</select>']
      : [label, `<input id="${k}" type="${type[f.type]}"${f.type === 'number' ? ' step="any"' : ''} value={values.${k}} ${change} ${aria} />`];
    const block = ['<p>', ...body.map(l => '  ' + l), `  {errors.${k} && <span id="${k}-error" role="alert">{errors.${k}}</span>}`, '</p>'].map(l => pad + l);
    return f.show ? [`      {${showName(f)} && (`, ...block, '      )}'].join('\n') : block.join('\n');
  }).join('\n');

  const shown = ordered.filter(f => f.show).map(f => `  const ${showName(f)} = ${test(f.show!)};`).join('\n');
  return `import { useState, type FormEvent } from 'react';

const empty = {
${form.fields.map(f => `  ${key[f.id]}: ${f.type === 'checkbox' ? 'false' : f.type === 'file' ? 'null as File | null' : "''"},`).join('\n')}
};
export type ${name}Values = typeof empty;

/** onSubmit receives only the answers to fields that were showing. */
export function ${name}({ onSubmit }: { onSubmit: (values: Partial<${name}Values>) => void }) {
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof ${name}Values, string>>>({});
  function set<K extends keyof ${name}Values>(key: K, value: ${name}Values[K]) {
    setValues(old => ({ ...old, [key]: value }));
  }
${shown ? '\n' + shown + '\n' : ''}
  function submit(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
${checks}
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
${form.fields.map(f => `      ${f.show ? `...(${showName(f)} && { ${key[f.id]}: values.${key[f.id]} })` : `${key[f.id]}: values.${key[f.id]}`},`).join('\n')}
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <h2>${jsx(form.title)}</h2>
${inputs}
      <button type="submit">Submit</button>
    </form>
  );
}
`;
}

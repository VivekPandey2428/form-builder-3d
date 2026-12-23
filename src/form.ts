/* The form model: fields, rules and checks. No React and no 3D in here. */

export type FieldType = 'text' | 'email' | 'phone' | 'number' | 'date' | 'choice' | 'checkbox' | 'file';
export type Op = 'filled' | 'is' | 'isNot' | 'gt' | 'lt';
export type Format = 'any' | 'pan' | 'pincode';
export interface Condition { field: string; op: Op; value: string }
export interface Field {
  id: string; type: FieldType; label: string;
  /** null means always shown */
  show: Condition | null;
  required: boolean | Condition;
  options: string[]; format: Format; min: string; max: string;
}
export interface Form { title: string; fields: Field[] }
/** Answers by field id. A ticked box is "yes"; a file is its name. */
export type Values = Record<string, string>;

export const MAX_FIELDS = 12;
export const TYPES: Record<FieldType, string> = { text: 'Text', email: 'Email', phone: 'Phone', number: 'Number', date: 'Date', choice: 'Choice', checkbox: 'Tick box', file: 'File' };
export const FORMATS: Record<Format, string> = { any: 'Any text', pan: 'PAN', pincode: 'PIN code' };
export const PATTERNS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, phone: /^\+?\d[\d\s-]{8,14}\d$/, pan: /^[A-Z]{5}\d{4}[A-Z]$/, pincode: /^[1-9]\d{5}$/,
};
export const HINTS = { email: 'Enter an email like name@example.com', phone: 'Enter a phone number with 10 or more digits', pan: 'Enter a PAN like ABCDE1234F', pincode: 'Enter a 6-digit PIN code' };

/** The comparisons that make sense for each kind of field, most useful first. */
export function opsFor(type: FieldType): [Op, string][] {
  switch (type) {
    case 'number': return [['gt', 'is more than'], ['lt', 'is less than'], ['is', 'is exactly'], ['filled', 'is filled in']];
    case 'date': return [['gt', 'is after'], ['lt', 'is before'], ['filled', 'is filled in']];
    case 'choice': return [['is', 'is'], ['isNot', 'is not'], ['filled', 'is chosen']];
    case 'text': return [['filled', 'is filled in'], ['is', 'is exactly']];
    case 'checkbox': return [['filled', 'is ticked']];
    default: return [['filled', 'is filled in']];
  }
}

export function newField(form: Form, type: FieldType, patch: Partial<Field> = {}): Field {
  const id = 'f' + (Math.max(0, ...form.fields.map(f => Number(f.id.slice(1)) || 0)) + 1);
  return { id, type, label: { text: 'Text', email: 'Email', phone: 'Phone number', number: 'Number', date: 'Date', choice: 'Choose one', checkbox: 'I agree', file: 'Upload a file' }[type], show: null, required: false, options: type === 'choice' ? ['Option 1', 'Option 2'] : [], format: 'any', min: '', max: '', ...patch };
}

export function defaultCondition(source: Field): Condition {
  const op = opsFor(source.type)[0][0];
  return { field: source.id, op, value: source.type === 'choice' ? source.options[0] ?? '' : '' };
}

const byId = (form: Form, id: string) => form.fields.find(f => f.id === id);

/** Fields a "show" rule on `id` may use: any that do not themselves depend on `id`, so rules can never loop. */
export function showSources(form: Form, id: string): Field[] {
  const dependsOn = (from: string, seen = new Set<string>()): boolean => {
    if (from === id) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    const next = byId(form, from)?.show?.field;
    return next !== undefined && dependsOn(next, seen);
  };
  return form.fields.filter(f => !dependsOn(f.id));
}

/** An unanswered or hidden field never meets a condition. */
export function meets(form: Form, values: Values, c: Condition): boolean {
  const source = byId(form, c.field), v = values[c.field] ?? '';
  if (!source || v.trim() === '' || !isShown(form, values, source)) return false;
  switch (c.op) {
    case 'filled': return true;
    case 'is': return source.type === 'number' ? c.value !== '' && Number(v) === Number(c.value) : v === c.value;
    case 'isNot': return v !== c.value;
    case 'gt': return c.value !== '' && (source.type === 'number' ? Number(v) > Number(c.value) : v > c.value);
    case 'lt': return c.value !== '' && (source.type === 'number' ? Number(v) < Number(c.value) : v < c.value);
  }
}
export function isShown(form: Form, values: Values, field: Field): boolean { return !field.show || meets(form, values, field.show); }
export function isRequired(form: Form, values: Values, field: Field): boolean { return typeof field.required === 'boolean' ? field.required : meets(form, values, field.required); }

export function checkField(form: Form, values: Values, field: Field): string | null {
  const v = (values[field.id] ?? '').trim();
  if (!v) return isRequired(form, values, field) ? requiredMessage(field) : null;
  if (field.type === 'email' && !PATTERNS.email.test(v)) return HINTS.email;
  if (field.type === 'phone' && !PATTERNS.phone.test(v)) return HINTS.phone;
  if (field.type === 'text' && field.format !== 'any' && !PATTERNS[field.format].test(v)) return HINTS[field.format];
  if (field.type === 'number') {
    if (!Number.isFinite(Number(v))) return 'Enter a number';
    if (field.min !== '' && Number(v) < Number(field.min)) return `Enter ${field.min} or more`;
    if (field.max !== '' && Number(v) > Number(field.max)) return `Enter ${field.max} or less`;
  }
  return null;
}
export function requiredMessage(field: Field): string {
  return field.type === 'checkbox' ? 'Tick this box to continue' : field.type === 'choice' ? 'Choose an option' : field.type === 'file' ? 'Choose a file' : field.type === 'date' ? 'Enter a date' : `Enter ${/^[A-Z][a-z]/.test(field.label) ? field.label[0].toLowerCase() + field.label.slice(1) : field.label || 'a value'}`;
}
export function checkForm(form: Form, values: Values): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of form.fields) { const e = isShown(form, values, f) && checkField(form, values, f); if (e) errors[f.id] = e; }
  return errors;
}

export function describe(form: Form, c: Condition): string {
  const s = byId(form, c.field); if (!s) return '';
  const words = opsFor(s.type).find(o => o[0] === c.op)?.[1] ?? '';
  return `${s.label} ${words}${c.op === 'filled' ? '' : ' ' + (s.type === 'number' && c.value !== '' ? Number(c.value).toLocaleString('en-IN') : c.value || '…')}`;
}

/* ---------- Editing, with undo ---------- */
export type Action =
  | { do: 'add'; type: FieldType; at?: number } | { do: 'remove'; id: string } | { do: 'move'; id: string; to: number }
  | { do: 'update'; id: string; patch: Partial<Field> } | { do: 'title'; title: string } | { do: 'load'; form: Form } | { do: 'undo' } | { do: 'redo' };
export interface History { form: Form; past: Form[]; future: Form[]; last: string }
export const start = (form: Form): History => ({ form, past: [], future: [], last: '' });

function mapRules(f: Field, fn: (c: Condition) => Condition | null): Field {
  const show = f.show && fn(f.show), required = typeof f.required === 'object' ? fn(f.required) ?? true : f.required;
  return show === f.show && required === f.required ? f : { ...f, show, required };
}
export function edit(form: Form, a: Exclude<Action, { do: 'undo' | 'redo' }>): Form {
  const fields = form.fields;
  switch (a.do) {
    case 'load': return a.form;
    case 'title': return { ...form, title: a.title };
    case 'add': if (fields.length >= MAX_FIELDS) return form; return { ...form, fields: fields.toSpliced(a.at ?? fields.length, 0, newField(form, a.type)) };
    // a rule that pointed at the removed field goes with it
    case 'remove': return { ...form, fields: fields.filter(f => f.id !== a.id).map(f => mapRules(f, c => (c.field === a.id ? null : c))) };
    case 'move': {
      const from = fields.findIndex(f => f.id === a.id), to = Math.max(0, Math.min(fields.length - 1, a.to));
      return from < 0 || from === to ? form : { ...form, fields: fields.toSpliced(from, 1).toSpliced(to, 0, fields[from]) };
    }
    case 'update': {
      const old = byId(form, a.id), options = a.patch.options;
      let next = fields.map(f => (f.id === a.id ? { ...f, ...a.patch } : f));
      if (old && options) next = next.map(f => mapRules(f, c => { // keep rules in step when an option is renamed or removed
        if (c.field !== a.id || c.op === 'filled' || options.includes(c.value)) return c;
        const i = old.options.indexOf(c.value); return { ...c, value: (options.length === old.options.length ? options[i] : undefined) ?? options[0] ?? '' };
      }));
      return { ...form, fields: next };
    }
  }
}
export function reduce(h: History, a: Action): History {
  if (a.do === 'undo') return h.past.length ? { form: h.past.at(-1)!, past: h.past.slice(0, -1), future: [h.form, ...h.future], last: '' } : h;
  if (a.do === 'redo') return h.future.length ? { form: h.future[0], past: [...h.past, h.form], future: h.future.slice(1), last: '' } : h;
  const form = edit(h.form, a); if (form === h.form) return h;
  const key = a.do === 'title' ? 'title' : a.do === 'update' ? `${a.id}:${Object.keys(a.patch)}` : ''; // typing in one box is one undo step
  return { form, past: key && key === h.last ? h.past : [...h.past, h.form].slice(-60), future: [], last: key };
}

/* ---------- Starter forms ---------- */
function build(title: string, list: [FieldType, string, Partial<Field>?][]): Form {
  return list.reduce<Form>((form, [type, label, patch]) => ({ ...form, fields: [...form.fields, newField(form, type, { label, ...patch })] }), { title, fields: [] });
}
const when = (n: number, op: Op, value = ''): Condition => ({ field: 'f' + n, op, value });
export const TEMPLATES: { name: string; form: Form }[] = [
  { name: 'KYC', form: build('KYC details', [
    ['text', 'Full name', { required: true }], ['email', 'Email', { required: true }],
    ['choice', 'Residency', { required: true, options: ['Resident Indian', 'NRI'] }], ['text', 'Country of residence', { required: true, show: when(3, 'is', 'NRI') }],
    ['number', 'Annual income (₹)', { required: true, min: '0' }], ['text', 'PAN', { required: true, format: 'pan', show: when(5, 'gt', '500000') }],
    ['file', 'Address proof', { required: true }], ['checkbox', 'I confirm these details are correct', { required: true }]]) },
  { name: 'Loan application', form: build('Loan application', [
    ['text', 'Full name', { required: true }], ['phone', 'Phone number', { required: true }],
    ['number', 'Loan amount (₹)', { required: true, min: '10000', max: '5000000' }], ['choice', 'Employment', { required: true, options: ['Salaried', 'Self-employed'] }],
    ['text', 'Employer', { required: true, show: when(4, 'is', 'Salaried') }], ['text', 'Business name', { required: true, show: when(4, 'is', 'Self-employed') }],
    ['file', 'Income proof', { required: when(3, 'gt', '200000') }]]) },
  { name: 'Event sign-up', form: build('Event sign-up', [
    ['text', 'Name', { required: true }], ['email', 'Email', { required: true }], ['choice', 'How will you join?', { required: true, options: ['In person', 'Online'] }],
    ['choice', 'Meal', { show: when(3, 'is', 'In person'), options: ['Vegetarian', 'Vegan', 'Non-vegetarian'] }], ['checkbox', 'Send me the recording']]) },
];
export const BLANK: Form = { title: 'Untitled form', fields: [] };

/** Accept a saved form only if it has the right shape. */
export function parseSaved(text: string | null): Form | null {
  try {
    const f = JSON.parse(text ?? '') as Form;
    const ok = typeof f.title === 'string' && Array.isArray(f.fields) && f.fields.length <= MAX_FIELDS && f.fields.every(x => typeof x.id === 'string' && x.type in TYPES && typeof x.label === 'string' && Array.isArray(x.options) && x.format in FORMATS && 'show' in x && 'required' in x && typeof x.min === 'string' && typeof x.max === 'string');
    return ok ? f : null;
  } catch { return null; }
}

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { transformWithOxc } from 'vite';
import { keysFor, toJson, toReact } from './exporters';
import { BLANK, checkForm, edit, isShown, MAX_FIELDS, newField, parseSaved, reduce, showSources, start, TEMPLATES, type Form, type Values } from './form';

const kyc = TEMPLATES[0].form, loan = TEMPLATES[1].form;
const field = (f: Form, label: string) => f.fields.find(x => x.label === label)!;

describe('rules', () => {
  it('shows PAN only above the income limit', () => {
    const pan = field(kyc, 'PAN');
    expect([isShown(kyc, {}, pan), isShown(kyc, { f5: '500000' }, pan), isShown(kyc, { f5: '500001' }, pan)]).toEqual([false, false, true]);
  });
  it('treats a hidden source as unanswered', () => {
    let f = edit(kyc, { do: 'add', type: 'text' }); const id = f.fields.at(-1)!.id;
    f = edit(f, { do: 'update', id, patch: { show: { field: 'f4', op: 'filled', value: '' } } });
    expect(isShown(f, { f3: 'NRI', f4: 'Kenya' }, f.fields.at(-1)!)).toBe(true);
    expect(isShown(f, { f3: 'Resident Indian', f4: 'Kenya' }, f.fields.at(-1)!)).toBe(false);
  });
  it('never offers a source that would make a loop', () => {
    expect(showSources(kyc, 'f5').map(f => f.id)).not.toContain('f6');
    expect(showSources(kyc, 'f6').map(f => f.id)).toContain('f5');
  });
  it('requires a field only when its condition is met', () => {
    const v = { f1: 'A', f2: '9876543210', f3: '200000', f4: 'Salaried', f5: 'X' };
    expect(checkForm(loan, v)).toEqual({}); expect(checkForm(loan, { ...v, f3: '200001' })).toHaveProperty('f7');
  });
  it('checks formats and limits, and ignores hidden fields', () => {
    const e = checkForm(kyc, { f1: ' ', f2: 'nope', f3: 'Resident Indian', f5: '900000', f6: 'abc', f7: 'a.pdf', f8: 'yes' });
    expect(Object.keys(e)).toEqual(['f1', 'f2', 'f6']); expect(checkForm(kyc, { f5: '-1' }).f5).toBe('Enter 0 or more');
  });
});

describe('editing', () => {
  it('removes rules that used a deleted field', () => {
    expect(field(edit(kyc, { do: 'remove', id: 'f5' }), 'PAN').show).toBeNull();
    expect(field(edit(loan, { do: 'remove', id: 'f3' }), 'Income proof').required).toBe(true);
  });
  it('keeps rules working when an option is renamed or removed', () => {
    const renamed = edit(kyc, { do: 'update', id: 'f3', patch: { options: ['Resident Indian', 'Non-resident'] } });
    expect(field(renamed, 'Country of residence').show?.value).toBe('Non-resident');
    expect(field(edit(kyc, { do: 'update', id: 'f3', patch: { options: ['Resident Indian'] } }), 'Country of residence').show?.value).toBe('Resident Indian');
  });
  it('moves, limits the size, and undoes typing as one step', () => {
    expect(edit(kyc, { do: 'move', id: 'f1', to: 2 }).fields.map(f => f.id).slice(0, 3)).toEqual(['f2', 'f3', 'f1']);
    let f = BLANK; for (let i = 0; i < 20; i++) f = edit(f, { do: 'add', type: 'text' }); expect(f.fields).toHaveLength(MAX_FIELDS);
    let h = start(kyc); for (const t of ['K', 'KY', 'KYC']) h = reduce(h, { do: 'title', title: t });
    expect(reduce(h, { do: 'undo' }).form.title).toBe('KYC details'); expect(reduce(reduce(h, { do: 'undo' }), { do: 'redo' }).form.title).toBe('KYC');
  });
  it('rejects damaged saved data', () => {
    expect(parseSaved(JSON.stringify(kyc))).toEqual(kyc); for (const bad of [null, '', '{}', '{"title":"x","fields":[{}]}', '[]']) expect(parseSaved(bad)).toBeNull();
  });
});

/** Compile the exported source and return the component it defines. */
async function compile(form: Form) {
  const { code } = await transformWithOxc(toReact(form), 'out.tsx', { jsx: { runtime: 'automatic', development: false } });
  const body = code.replace(/import \{([^}]*)\} from ["']react["'];?/g, (_, n: string) => `const {${n.replace(/ as /g, ': ')}} = React;`).replace(/import \{([^}]*)\} from ["']react\/jsx-runtime["'];?/g, (_, n: string) => `const {${n.replace(/ as /g, ': ')}} = jsxRuntime;`).replace(/^export \{[^}]*\};?$/gm, '').replace(/export function (\w+)/, 'exports.C = $1; function $1').replace(/\/\/# sourceMapping.*/, '');
  const exports: { C?: React.ComponentType<{ onSubmit: (v: unknown) => void }> } = {};
  new Function('React', 'jsxRuntime', 'exports', body)(React, jsxRuntime, exports);
  return exports.C!;
}

describe('exported React component', () => {
  afterEach(cleanup);
  it('follows the same rules and submits only visible answers', async () => {
    const C = await compile(kyc), sent = vi.fn(), user = userEvent.setup(); render(<C onSubmit={sent} />);
    await user.click(screen.getByRole('button', { name: 'Submit' })); expect(screen.getAllByRole('alert')).toHaveLength(6);
    await user.type(screen.getByLabelText('Full name'), 'Meera'); await user.type(screen.getByLabelText('Email'), 'm@example.com');
    await user.selectOptions(screen.getByLabelText('Residency'), 'NRI'); await user.type(screen.getByLabelText('Country of residence'), 'Kenya'); await user.selectOptions(screen.getByLabelText('Residency'), 'Resident Indian');
    expect(screen.queryByLabelText('PAN')).toBeNull(); await user.type(screen.getByLabelText('Annual income (₹)'), '600000'); await user.type(screen.getByLabelText('PAN'), 'ABCDE1234F');
    const proof = new File(['x'], 'bill.pdf'); await user.upload(screen.getByLabelText('Address proof'), proof); await user.click(screen.getByLabelText(/I confirm/));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    expect(sent.mock.calls[0][0]).toEqual({ fullName: 'Meera', email: 'm@example.com', residency: 'Resident Indian', annualIncome: '600000', pan: 'ABCDE1234F', addressProof: proof, iConfirmTheseDetailsAre: true });
  });
  it('survives awkward labels and repeated names', async () => {
    const nasty = `</label>{alert('x')} "quoted" \\ it's & <b>`; let f: Form = { title: '99 <Bad> {title}', fields: [] };
    for (const label of [nasty, 'नाम', '', 'Same', 'Same', '1st']) f = { ...f, fields: [...f.fields, newField(f, 'choice', { label, options: [nasty] })] };
    expect(new Set(Object.values(keysFor(f))).size).toBe(6); const C = await compile(f); render(<C onSubmit={() => {}} />);
    expect(document.querySelector('label')!.textContent).toBe(nasty); expect(document.querySelectorAll('option')[1]).toHaveValue(nasty); expect(document.querySelector('b')).toBeNull();
  });
  it('agrees with the builder on every rule, for many answers', async () => {
    for (const form of TEMPLATES.map(t => t.form)) {
      const C = await compile(form), user = userEvent.setup();
      const tries: Values[] = form.fields.filter(f => f.type === 'choice').flatMap(f => f.options.map(o => ({ [f.id]: o })));
      for (const values of tries) {
        render(<C onSubmit={() => {}} />); for (const [id, v] of Object.entries(values)) { const el = screen.queryByLabelText(form.fields.find(f => f.id === id)!.label); if (el) await user.selectOptions(el, v); }
        for (const f of form.fields) if (isShown(form, {}, form.fields.find(x => x.id === Object.keys(values)[0])!)) expect(!!screen.queryByLabelText(f.label), f.label).toBe(isShown(form, values, f));
        cleanup();
      }
    }
  });
  it('writes valid JSON with readable rules', () => {
    expect(JSON.parse(toJson(kyc)).fields[5]).toEqual({ key: 'pan', label: 'PAN', type: 'text', format: 'pan', required: true, showWhen: { field: 'annualIncome', gt: 500000 } });
  });
});

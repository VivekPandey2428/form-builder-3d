import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { componentName, toJson, toReact } from './exporters';
import { BLANK, checkForm, defaultCondition, describe, FORMATS, isRequired, isShown, MAX_FIELDS, newField, opsFor, parseSaved, reduce, showSources, start, TEMPLATES, TYPES, type Condition, type Field, type FieldType, type Form, type Op, type Values } from './form';
import { PinForm, type Block, type Handlers, type Mode } from './pins';

const SAVED = 'form-builder-3d';
const MODES: [Mode, string][] = [['build', 'Build'], ['fill', 'Try it'], ['export', 'Export']];
const load = () => { try { return parseSaved(localStorage.getItem(SAVED)); } catch { return null; } };

export function App() {
  const [history, act] = useReducer(reduce, null, () => start(load() ?? TEMPLATES[0].form)), form = history.form;
  const [mode, setMode] = useState<Mode>('build'), [active, setActive] = useState(''), [news, setNews] = useState('');
  const [values, setValues] = useState<Values>({}), [errors, setErrors] = useState<Record<string, string>>({}), [sent, setSent] = useState('');
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches), [flat, setFlat] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), pins = useRef<PinForm | null>(null), handlers = useRef<Handlers>(null!), panel = useRef<HTMLElement>(null);

  useEffect(() => { try { localStorage.setItem(SAVED, JSON.stringify(form)); } catch { /* private mode: nothing is kept */ } }, [form]);

  const move = useCallback((id: string, to: number) => {
    const at = Math.max(0, Math.min(form.fields.length - 1, to)), f = form.fields.find(x => x.id === id); if (!f || form.fields[at].id === id) return;
    act({ do: 'move', id, to: at }); setNews(`${f.label} moved to position ${at + 1} of ${form.fields.length}`);
  }, [form]);
  const add = useCallback((type: FieldType, at?: number) => {
    if (form.fields.length >= MAX_FIELDS) return setNews(`A form can have up to ${MAX_FIELDS} fields. Remove one to add another.`);
    const id = newField(form, type).id; act({ do: 'add', type, at }); setActive(id); setNews(`${TYPES[type]} field added`);
    requestAnimationFrame(() => { const el = document.getElementById('label-' + id) as HTMLInputElement | null; el?.focus({ preventScroll: true }); el?.select(); el?.closest('li')?.scrollIntoView({ block: 'nearest' }); });
  }, [form]);
  const remove = (f: Field) => {
    const i = form.fields.indexOf(f), next = form.fields[i + 1] ?? form.fields[i - 1]; act({ do: 'remove', id: f.id }); setActive(''); setNews(`${f.label} removed. Undo brings it back.`);
    requestAnimationFrame(() => document.getElementById(next ? 'pick-' + next.id : 'add-text')?.focus());
  };
  const select = (id: string) => {
    if (mode === 'fill') return document.getElementById('in-' + id)?.focus(); if (mode !== 'build') return;
    setActive(id); requestAnimationFrame(() => document.getElementById('pick-' + id)?.closest('li')?.scrollIntoView({ block: 'nearest' }));
  };
  handlers.current = { select, move };
  const change = (m: Mode) => { setMode(m); setActive(''); setErrors({}); setSent(''); setNews(''); panel.current?.scrollTo?.(0, 0); };
  const open = (f: Form) => { act({ do: 'load', form: f }); setActive(''); setValues({}); setErrors({}); setSent(''); setNews(`${f.title} opened. Undo brings back your last form.`); };

  const blocks = useMemo<Block[]>(() => form.fields.map(f => ({
    id: f.id, type: f.type, label: f.label || 'Untitled', options: f.options, error: mode === 'fill' && !!errors[f.id],
    note: mode === 'build' && f.show ? `If ${describe(form, f.show)}` : '', soft: mode === 'build' && !!f.show, value: mode === 'fill' ? values[f.id] ?? '' : '',
    required: mode === 'fill' ? isRequired(form, values, f) : f.required !== false, hidden: mode === 'fill' && !isShown(form, values, f),
  })), [form, mode, values, errors]);

  useEffect(() => { const p = new PinForm(canvas.current!, () => handlers.current); pins.current = p; setFlat(!p.ready); return () => { p.dispose(); pins.current = null; }; }, []);
  useEffect(() => { pins.current?.setPaused(paused); }, [paused]);
  useEffect(() => { pins.current?.set(blocks, mode, active); }, [blocks, mode, active]);

  const submit = () => {
    const found = checkForm(form, values), first = form.fields.find(f => found[f.id]); setErrors(found); setSent('');
    if (first) return document.getElementById('in-' + first.id)?.focus();
    const shown = form.fields.filter(f => isShown(form, values, f)); setActive(''); pins.current?.celebrate();
    setSent(`All ${shown.length} answers pass. Nothing was sent, because this is a preview.`);
  };

  return (
    <div className={flat ? 'flat' : ''}>
      <a className="skip" href="#panel">Skip to content</a>
      <canvas ref={canvas} id="pins" aria-hidden="true" />
      <header><a className="home" href="../#projects">← Vivek Pandey</a>{!flat && <button type="button" onClick={() => setPaused(!paused)}>{paused ? 'Play motion' : 'Pause motion'}</button>}</header>
      <main id="panel" ref={panel} tabIndex={-1}>
        <h1>3D Form Builder</h1>
        <div className="modes" role="group" aria-label="View">{MODES.map(([m, name]) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => change(m)}>{name}</button>)}</div>
        {mode === 'build' && <>
          <div className="row">
            <span>Start from</span>{TEMPLATES.map(t => <button key={t.name} type="button" className="plain" onClick={() => open(t.form)}>{t.name}</button>)}<button type="button" className="plain" onClick={() => open(BLANK)}>Blank</button>
          </div>
          <label className="title">Form name<input value={form.title} maxLength={60} onChange={e => act({ do: 'title', title: e.target.value })} /></label>
          <Palette full={form.fields.length >= MAX_FIELDS} add={add} pins={pins} />
          <div className="row head"><h2>Fields</h2><button type="button" className="plain" disabled={!history.past.length} onClick={() => { act({ do: 'undo' }); setNews('Undone'); }}>Undo</button><button type="button" className="plain" disabled={!history.future.length} onClick={() => { act({ do: 'redo' }); setNews('Redone'); }}>Redo</button></div>
          {form.fields.length ? <ol className="fields">{form.fields.map((f, i) => (
            <li key={f.id} className={f.id === active ? 'on' : ''}>
              <div className="bar">
                <button type="button" id={'pick-' + f.id} className="pick" aria-expanded={f.id === active} onClick={() => setActive(f.id === active ? '' : f.id)}
                  onKeyDown={e => { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(f.id, i + (e.key === 'ArrowUp' ? -1 : 1)); } }}>
                  <b>{f.label || 'Untitled'}</b><small>{TYPES[f.type]}{f.required === true ? ', required' : ''}{f.show ? `, shown if ${describe(form, f.show)}` : ''}</small></button>
                <button type="button" className="icon" aria-label={`Move ${f.label} up`} disabled={!i} onClick={() => move(f.id, i - 1)}>↑</button>
                <button type="button" className="icon" aria-label={`Move ${f.label} down`} disabled={i === form.fields.length - 1} onClick={() => move(f.id, i + 1)}>↓</button>
              </div>
              {f.id === active && <Editor form={form} field={f} update={patch => act({ do: 'update', id: f.id, patch })} remove={() => remove(f)} />}
            </li>))}</ol> : <p>No fields yet. Add one above, or drag it onto the pins.</p>}
        </>}
        {mode === 'fill' && <form noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
          <h2>{form.title || 'Untitled form'}</h2>
          {!form.fields.length && <p>This form has no fields yet. Add some in Build.</p>}
          {form.fields.filter(f => isShown(form, values, f)).map(f => <Answer key={f.id} field={f} required={isRequired(form, values, f)} value={values[f.id] ?? ''} error={errors[f.id]} focus={() => setActive(f.id)}
            set={v => { setValues({ ...values, [f.id]: v }); setSent(''); if (errors[f.id]) { const { [f.id]: _, ...rest } = errors; setErrors(rest); } }} />)}
          {!!form.fields.length && <div className="row"><button className="act">Submit</button><button type="button" className="plain" onClick={() => { setValues({}); setErrors({}); setSent(''); setActive(''); }}>Clear answers</button></div>}
          <p role="status">{sent}</p>
        </form>}
        {mode === 'export' && <Export form={form} />}
      </main>
      <div role="status">{mode === 'build' && news && <p className="news" key={news}>{news}</p>}</div>
    </div>
  );
}

/** Click to add at the end, or drag onto the pins to choose the place. */
function Palette({ full, add, pins }: { full: boolean; add(type: FieldType, at?: number): void; pins: React.RefObject<PinForm | null> }) {
  const [ghost, setGhost] = useState<{ type: FieldType; x: number; y: number } | null>(null), from = useRef<{ x: number; y: number; at: number; moved: boolean } | null>(null), dragged = useRef(false);
  const stop = () => { from.current = null; setGhost(null); pins.current?.clearGap(); };
  return <>
    <h2>Add a field</h2>
    <div className="palette">{(Object.keys(TYPES) as FieldType[]).map(type => (
      <button key={type} id={'add-' + type} type="button" disabled={full}
        onClick={() => { if (dragged.current) { dragged.current = false; return; } add(type); }}
        onPointerDown={e => { dragged.current = false; if (e.pointerType === 'touch' || e.button) return; from.current = { x: e.clientX, y: e.clientY, at: -1, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={e => { const d = from.current; if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6)) return; d.moved = true; d.at = pins.current?.hoverGap(e.clientX, e.clientY) ?? -1; setGhost({ type, x: e.clientX, y: e.clientY }); }}
        onPointerUp={() => { const d = from.current; stop(); if (!d?.moved) return; dragged.current = true; if (d.at >= 0) add(type, d.at); }} onPointerCancel={stop}>{TYPES[type]}</button>))}</div>
    <p className="note">{full ? `That's the most a form can hold: ${MAX_FIELDS} fields.` : 'Click to add at the end, or drag onto the pins. Drag blocks there to reorder them.'}</p>
    {ghost && <span className="ghost" style={{ translate: `${ghost.x}px ${ghost.y}px` }}>{TYPES[ghost.type]}</span>}
  </>;
}

function Editor({ form, field: f, update, remove }: { form: Form; field: Field; update(patch: Partial<Field>): void; remove(): void }) {
  const sources = showSources(form, f.id), others = form.fields.filter(x => x.id !== f.id), [optionText, setOptionText] = useState(f.options.join('\n'));
  useEffect(() => { setOptionText(t => (parseOptions(t).join('\n') === f.options.join('\n') ? t : f.options.join('\n'))); }, [f.options]); // follow undo without disturbing typing
  return <div className="editor">
    <label>Label<input id={'label-' + f.id} value={f.label} maxLength={80} onChange={e => update({ label: e.target.value })} /></label>
    {f.type === 'choice' && <label>Options, one per line<textarea rows={Math.max(2, optionText.split('\n').length)} value={optionText} onChange={e => { setOptionText(e.target.value); const o = parseOptions(e.target.value); if (o.length) update({ options: o }); }} /></label>}
    {f.type === 'text' && <label>Accepts<select value={f.format} onChange={e => update({ format: e.target.value as Field['format'] })}>{Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
    {f.type === 'number' && <div className="pair"><label>Smallest<input type="number" step="any" value={f.min} onChange={e => update({ min: e.target.value })} /></label><label>Largest<input type="number" step="any" value={f.max} onChange={e => update({ max: e.target.value })} /></label></div>}
    <Rule name="Required" form={form} sources={others} condition={typeof f.required === 'object' ? f.required : null} plain={f.required === true ? 'yes' : 'no'} choices={[['no', 'No'], ['yes', 'Yes']]} pick={v => update({ required: v === 'yes' })} set={required => update({ required })} />
    <Rule name="Show this field" form={form} sources={sources} condition={f.show} plain="always" choices={[['always', 'Always']]} pick={() => update({ show: null })} set={show => update({ show })} />
    <button type="button" className="plain" onClick={remove}>Remove field</button>
  </div>;
}
const parseOptions = (t: string) => [...new Set(t.split('\n').map(s => s.trim()).filter(Boolean))].slice(0, 12);

function Rule({ name, form, sources, condition: c, plain, choices, pick, set }: { name: string; form: Form; sources: Field[]; condition: Condition | null; plain: string; choices: [string, string][]; pick(v: string): void; set(c: Condition): void }) {
  const source = c && form.fields.find(f => f.id === c.field);
  return <fieldset><legend>{name}</legend><div className="rule">
    <select aria-label={name} value={c ? 'if' : plain} onChange={e => (e.target.value === 'if' ? set(defaultCondition(sources[0])) : pick(e.target.value))}>{choices.map(([v, t]) => <option key={v} value={v}>{t}</option>)}{(sources.length > 0 || c) && <option value="if">Only if…</option>}</select>
    {c && source && <>
      <select aria-label="Which field" value={c.field} onChange={e => set(defaultCondition(sources.find(s => s.id === e.target.value)!))}>{sources.map(s => <option key={s.id} value={s.id}>{s.label || 'Untitled'}</option>)}</select>
      <select aria-label="Comparison" value={c.op} onChange={e => set({ ...c, op: e.target.value as Op })}>{opsFor(source.type).map(([o, t]) => <option key={o} value={o}>{t}</option>)}</select>
      {c.op !== 'filled' && (source.type === 'choice' ? <select aria-label="Answer" value={c.value} onChange={e => set({ ...c, value: e.target.value })}>{source.options.map(o => <option key={o}>{o}</option>)}</select>
        : <input aria-label="Value" type={source.type === 'number' ? 'number' : source.type === 'date' ? 'date' : 'text'} step="any" value={c.value} onChange={e => set({ ...c, value: e.target.value })} />)}
    </>}
  </div></fieldset>;
}

function Answer({ field: f, required, value, error, set, focus }: { field: Field; required: boolean; value: string; error?: string; set(v: string): void; focus(): void }) {
  const id = 'in-' + f.id, aria = { id, onFocus: focus, 'aria-invalid': !!error, 'aria-required': required, 'aria-describedby': error ? id + '-error' : undefined } as const;
  const label = <label htmlFor={id}>{f.label || 'Untitled'}{!required && <small> (optional)</small>}</label>;
  return <div className={f.type === 'checkbox' ? 'answer tick' : 'answer'}>
    {f.type === 'checkbox' ? <><input type="checkbox" {...aria} checked={!!value} onChange={e => set(e.target.checked ? 'yes' : '')} />{label}</>
      : f.type === 'file' ? <>{label}<input type="file" {...aria} onChange={e => set(e.target.files?.[0]?.name ?? '')} /></>
      : f.type === 'choice' ? <>{label}<select {...aria} value={value} onChange={e => set(e.target.value)}><option value="">Choose one</option>{f.options.map(o => <option key={o}>{o}</option>)}</select></>
      : <>{label}<input {...aria} type={{ text: 'text', email: 'email', phone: 'tel', number: 'number', date: 'date' }[f.type]} step={f.type === 'number' ? 'any' : undefined} value={value} onChange={e => set(f.format === 'pan' ? e.target.value.toUpperCase() : e.target.value)} /></>}
    {error && <p id={id + '-error'} className="error">{error}</p>}
  </div>;
}

function Export({ form }: { form: Form }) {
  const [kind, setKind] = useState<'react' | 'json'>('react'), [note, setNote] = useState('');
  const text = useMemo(() => (kind === 'react' ? toReact(form) : toJson(form)), [form, kind]), file = kind === 'react' ? componentName(form) + '.tsx' : componentName(form) + '.json';
  if (!form.fields.length) return <p>This form has no fields yet. Add some in Build, then export it.</p>;
  const copy = async () => { try { await navigator.clipboard.writeText(text); setNote('Copied'); } catch { setNote('Your browser blocked copying. Use Download instead.'); } };
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setNote(`${file} downloaded`); };
  return <>
    <h2>{file}</h2>
    <p>{kind === 'react' ? 'A standalone component with your rules and checks written out. It needs only React.' : 'The form as data, with its rules, for your own renderer or API.'}</p>
    <div className="row" role="group" aria-label="Format"><button type="button" className="plain" aria-pressed={kind === 'react'} onClick={() => { setKind('react'); setNote(''); }}>React</button><button type="button" className="plain" aria-pressed={kind === 'json'} onClick={() => { setKind('json'); setNote(''); }}>JSON</button></div>
    <pre tabIndex={0} role="region" aria-label={file}><code>{text}</code></pre>
    <div className="row"><button type="button" className="act" onClick={copy}>Copy code</button><button type="button" className="plain" onClick={save}>Download file</button><span role="status">{note}</span></div>
  </>;
}

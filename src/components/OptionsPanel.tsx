import type { OptionValue, ToolOption } from '../tools/registry';
import type { Options } from '../tools/types';

export function defaultOptions(opts: ToolOption[] = []): Options {
  return Object.fromEntries(opts.map((o) => [o.id, o.default]));
}

function visible(o: ToolOption, values: Options) {
  if (!o.showIf) return true;
  const v = values[o.showIf.id];
  return Array.isArray(o.showIf.equals) ? o.showIf.equals.includes(v) : o.showIf.equals === v;
}

export function OptionsPanel({ options, values, onChange }: { options?: ToolOption[]; values: Options; onChange: (v: Options) => void }) {
  if (!options?.length) return null;
  const set = (id: string, v: OptionValue) => onChange({ ...values, [id]: v });
  return (
    <fieldset className="options">
      <legend>Options</legend>
      {options.filter((o) => visible(o, values)).map((o) => {
        const id = `opt-${o.id}`;
        const v = values[o.id];
        if (o.type === 'checkbox') {
          return (
            <label key={o.id} className="check" htmlFor={id}>
              <input id={id} type="checkbox" checked={!!v} onChange={(e) => set(o.id, e.target.checked)} /> {o.label}
              {o.help && <span className="field-hint">{o.help}</span>}
            </label>
          );
        }
        return (
          <label key={o.id} className="field" htmlFor={id}>
            <span className="field-label">
              {o.label}
              {o.type === 'range' && <output className="muted"> {typeof v === 'number' && v <= 1 ? `${Math.round(v * 100)}%` : String(v)}</output>}
            </span>
            {o.type === 'select' ? (
              <select id={id} className="input" value={String(v)} onChange={(e) => set(o.id, e.target.value)}>
                {o.choices!.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            ) : o.type === 'range' ? (
              <input id={id} type="range" min={o.min} max={o.max} step={o.step} value={Number(v)} onChange={(e) => set(o.id, Number(e.target.value))} />
            ) : o.type === 'number' ? (
              <input id={id} className="input" type="number" min={o.min} max={o.max} step={o.step} value={String(v)} onChange={(e) => set(o.id, e.target.value === '' ? '' : Number(e.target.value))} />
            ) : (
              <input id={id} className="input" type="text" value={String(v)} onChange={(e) => set(o.id, e.target.value)} />
            )}
            {o.help && <span className="field-hint">{o.help}</span>}
          </label>
        );
      })}
    </fieldset>
  );
}

import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';

interface FieldProps {
  label: string;
  hint?: string;
  /** Hides the label visually, for example in tables with a header row. */
  compact?: boolean;
}

interface TextFieldProps extends FieldProps {
  value: string;
  schema: z.ZodType<string>;
  onCommit: (value: string) => void;
  /** Changes the input before it is checked, for example to upper case. */
  normalize?: (value: string) => string;
  /** Additional check, returns a key below errors. */
  validate?: (value: string) => string | undefined;
  mono?: boolean;
}

/** Text input that only hands over valid values. The change is applied when the field loses focus. */
export function TextField({
  label,
  hint,
  compact,
  value,
  schema,
  onCommit,
  normalize = (text) => text.trim(),
  validate,
  mono,
}: TextFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();

  const commit = () => {
    if (draft === undefined) return;
    const text = normalize(draft);
    const result = schema.safeParse(text);
    const problem = result.success ? validate?.(text) : result.error.issues[0]?.message;
    setError(problem);
    if (problem) return;
    setDraft(undefined);
    if (text !== value) onCommit(text);
  };

  return (
    <div className={compact ? 'field field-compact' : 'field'}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={mono ? 'mono' : undefined}
        value={draft ?? value}
        aria-invalid={error !== undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === 'Enter' && commit()}
      />
      {error ? (
        <p id={`${id}-note`} className="field-error" role="alert">
          {t(`errors.${error}`)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-note`} className="field-hint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

interface NumberFieldProps extends Omit<TextFieldProps, 'value' | 'schema' | 'onCommit' | 'validate' | 'normalize'> {
  value: number;
  schema: z.ZodType<number>;
  onCommit: (value: number) => void;
}

export function NumberField({ value, schema, onCommit, ...rest }: NumberFieldProps) {
  const asNumber = (text: string) => (/^\d{1,6}$/.test(text) ? Number(text) : Number.NaN);
  const textSchema = {
    safeParse: (text: string) => {
      const number = asNumber(text);
      if (Number.isNaN(number)) return { success: false, error: { issues: [{ message: 'invalidNumber' }] } };
      return schema.safeParse(number);
    },
  } as unknown as z.ZodType<string>;
  return <TextField {...rest} value={String(value)} schema={textSchema} onCommit={(text) => onCommit(asNumber(text))} />;
}

interface SelectFieldProps<Value extends string> extends FieldProps {
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
}

export function SelectField<Value extends string>({
  label,
  hint,
  compact,
  value,
  options,
  onChange,
}: SelectFieldProps<Value>) {
  const id = useId();
  return (
    <div className={compact ? 'field field-compact' : 'field'}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value as Value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

interface CheckFieldProps {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function CheckField({ label, checked, onChange }: CheckFieldProps) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

interface ChoiceProps<Value extends string> {
  legend: string;
  value: Value;
  options: { value: Value; label: string; description: string; note?: string }[];
  onChange: (value: Value) => void;
}

export function Choice<Value extends string>({ legend, value, options, onChange }: ChoiceProps<Value>) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span>
            <strong>{option.label}</strong>
            <span>{option.description}</span>
            {option.note && <span className="model-note">{option.note}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

interface Instruction {
  title: string;
  text: string;
  /** Commands to type, one per line. */
  code?: string;
}

/** Numbered instructions next to each other. */
export function HowTo({ steps }: { steps: Instruction[] }) {
  return (
    <ol className="how-to">
      {steps.map(({ title, text, code }) => (
        <li key={title}>
          <strong>{title}</strong>
          <p>{text}</p>
          {code && <pre tabIndex={0}>{code}</pre>}
        </li>
      ))}
    </ol>
  );
}

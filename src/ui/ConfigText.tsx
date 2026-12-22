/** The first word of a line or an IPv4 address. The brackets keep both in the result of split(). */
const HIGHLIGHTED = /(^ *[a-z][\w-]*|\b\d+\.\d+\.\d+\.\d+\b)/m;

/** Configuration with coloured commands and addresses. The text itself stays the same. */
export function ConfigText({ text }: { text: string }) {
  return (
    <pre tabIndex={0}>
      {text.split(HIGHLIGHTED).map((part, index) =>
        // Every second part is a match.
        index % 2 === 1 ? (
          <span key={index} className={/^\d/.test(part) ? 'config-address' : 'config-command'}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </pre>
  );
}

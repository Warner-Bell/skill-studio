/**
 * Generation response parsing (R3.2, R16.2). Pure + unit-testable.
 *
 * Nova Pro (primary) returns raw JSON; the Claude Sonnet 4.6 fallback wraps its JSON in
 * ```json code fences. This strips fences defensively and extracts the JSON object, then
 * returns the three structured fields.
 */

export interface GeneratedFields {
  name: string;
  description: string;
  body: string;
}

export function parseGenerationResponse(raw: string): GeneratedFields {
  let text = (raw ?? '').trim();

  // Strip a wrapping code fence: ```json ... ``` or ``` ... ```
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(text);
  if (fenced) text = fenced[1].trim();

  // If prose still surrounds the object, slice the first balanced {...} span.
  if (!(text.startsWith('{') && text.endsWith('}'))) {
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first >= 0 && last > first) text = text.slice(first, last + 1);
  }

  const obj = JSON.parse(text) as Record<string, unknown>;
  return {
    name: String(obj.name ?? ''),
    description: String(obj.description ?? ''),
    body: String(obj.body ?? ''),
  };
}

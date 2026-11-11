import { describe, it, expect } from 'vitest';
import { parseGenerationResponse } from '../generation';

describe('parseGenerationResponse (R3.2, R16.2)', () => {
  const fields = { name: 'ticket-summarizer', description: 'summarize tickets', body: '# Body' };

  it('parses raw JSON (Nova Pro style)', () => {
    expect(parseGenerationResponse(JSON.stringify(fields))).toEqual(fields);
  });

  it('parses ```json-fenced JSON (Sonnet 4.6 fallback style)', () => {
    const fenced = '```json\n' + JSON.stringify(fields) + '\n```';
    expect(parseGenerationResponse(fenced)).toEqual(fields);
  });

  it('parses a bare ``` fence without the json label', () => {
    const fenced = '```\n' + JSON.stringify(fields) + '\n```';
    expect(parseGenerationResponse(fenced)).toEqual(fields);
  });

  it('extracts the object when surrounded by prose', () => {
    const prose = 'Here you go:\n' + JSON.stringify(fields) + '\nHope that helps!';
    expect(parseGenerationResponse(prose)).toEqual(fields);
  });

  it('defaults missing keys to empty strings', () => {
    expect(parseGenerationResponse('{"name":"x"}')).toEqual({
      name: 'x',
      description: '',
      body: '',
    });
  });

  it('throws on unparseable content (caller maps to error status)', () => {
    expect(() => parseGenerationResponse('not json at all')).toThrow();
  });
});

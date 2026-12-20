// testing
import { diffOpenApi } from './openapi-diff';

describe('diffOpenApi', () => {
  const base = {
    paths: { '/a': { get: { summary: 'A', responses: { '200': { description: 'ok' } } } } },
    components: { schemas: { Thing: { type: 'object' } } },
  };

  it('reports nothing for equal documents, whatever the key order', () => {
    const reordered = { components: base.components, paths: base.paths };

    expect(diffOpenApi(base, reordered)).toEqual([]);
  });

  it('names an operation that appears or disappears', () => {
    const changed = { ...base, paths: { ...base.paths, '/b': { post: { summary: 'B' } } } };

    expect(diffOpenApi(base, changed)).toEqual(['+ /paths//b (added)']);
    expect(diffOpenApi(changed, base)).toEqual(['- /paths//b (removed)']);
  });

  it('shows the path and both values of a changed field', () => {
    const changed = structuredClone(base);
    changed.paths['/a'].get.summary = 'Another';

    expect(diffOpenApi(base, changed)).toEqual(['~ /paths//a/get/summary: "A" -> "Another"']);
  });

  it('caps a very long diff', () => {
    const many = Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`k${index}`, index]));

    const lines = diffOpenApi({}, many);

    expect(lines).toHaveLength(61);
    expect(lines[60]).toContain('40 more');
  });
});

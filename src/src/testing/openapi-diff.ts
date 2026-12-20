// A readable list of what differs between two OpenAPI documents (or any JSON values), one line per difference with
// the path where it happens. Operations and schemas that appear or disappear are reported as a whole, not value by value.
const MAX_LINES = 60;
const MAX_VALUE_LENGTH = 80;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const isObject = (value: unknown): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const show = (value: unknown): string => {
  const text = JSON.stringify(value) ?? 'undefined';
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}...` : text;
};

function collect(expected: unknown, actual: unknown, path: string, lines: string[]): void {
  if (JSON.stringify(expected) === JSON.stringify(actual)) return;
  if (isObject(expected) && isObject(actual)) {
    for (const key of [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort()) {
      const child = `${path}/${key}`;
      if (!(key in actual)) lines.push(`- ${child} (removed)`);
      else if (!(key in expected)) lines.push(`+ ${child} (added)`);
      else collect(expected[key], actual[key], child, lines);
    }
    return;
  }
  if (Array.isArray(expected) && Array.isArray(actual) && expected.length === actual.length) {
    expected.forEach((item, index) => collect(item, actual[index], `${path}/${index}`, lines));
    return;
  }
  lines.push(`~ ${path || '/'}: ${show(expected)} -> ${show(actual)}`);
}

export function diffOpenApi(expected: unknown, actual: unknown): string[] {
  const lines: string[] = [];
  collect(expected, actual, '', lines);
  if (lines.length <= MAX_LINES) return lines;
  return [...lines.slice(0, MAX_LINES), `... and ${lines.length - MAX_LINES} more differences`];
}

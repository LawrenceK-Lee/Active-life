// Minimal RFC 4180 CSV reader (quoted fields, "" escapes, CRLF/LF, UTF-8 BOM). Dependency-free.

/** Yields each row as an array of raw string fields. */
export function* iterateCsv(text: string): Generator<string[]> {
  const n = text.length;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let rowStarted = false;

  while (i < n) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      // Copy the run up to the next quote in one go.
      const next = text.indexOf('"', i);
      const end = next === -1 ? n : next;
      field += text.slice(i, end);
      i = end;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      rowStarted = true;
      i++;
    } else if (c === ',') {
      row.push(field);
      field = '';
      rowStarted = true;
      i++;
    } else if (c === '\r' || c === '\n') {
      if (rowStarted || field !== '') {
        row.push(field);
        yield row;
      }
      row = [];
      field = '';
      rowStarted = false;
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
    } else {
      // Copy the unquoted run up to the next delimiter in one go.
      let end = i + 1;
      while (end < n) {
        const d = text[end];
        if (d === ',' || d === '\r' || d === '\n' || d === '"') break;
        end++;
      }
      field += text.slice(i, end);
      rowStarted = true;
      i = end;
    }
  }
  if (rowStarted || field !== '') {
    row.push(field);
    yield row;
  }
}

/** Yields one object per data row, keyed by the (trimmed) header row. Blank lines are skipped. */
export function* iterateCsvRecords(text: string): Generator<Record<string, string>> {
  let header: string[] | null = null;
  for (const row of iterateCsv(text)) {
    if (!header) {
      header = row.map((h) => h.trim());
      continue;
    }
    const record: Record<string, string> = {};
    for (let j = 0; j < header.length; j++) record[header[j]] = row[j] ?? '';
    yield record;
  }
}

export function parseCsvRecords(text: string): Record<string, string>[] {
  return Array.from(iterateCsvRecords(text));
}

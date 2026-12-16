import { checkImportUrl, MAX_IMAGE_BASE64, parseImportRequest } from '../validate.ts';

describe('checkImportUrl', () => {
  it('accepts public http(s) pages and drops the fragment', () => {
    const r = checkImportUrl(' https://www.example.com/recipes/stew#comments ');
    expect(r.ok && r.value.toString()).toBe('https://www.example.com/recipes/stew');
    expect(checkImportUrl('http://example.co.uk/a').ok).toBe(true);
    expect(checkImportUrl('https://example.com:443/a').ok).toBe(true);
  });

  it.each([
    'ftp://example.com/a',
    'file:///etc/passwd',
    'http://localhost/a',
    'http://127.0.0.1/a',
    'http://10.0.0.5/a',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/a',
    'http://intranet/a',
    'http://printer.local/a',
    'http://db.internal/a',
    'https://user:pw@example.com/a',
    'https://example.com:8080/a',
    'not a url',
  ])('refuses %s', (url) => {
    expect(checkImportUrl(url).ok).toBe(false);
  });
});

describe('parseImportRequest', () => {
  it('parses a url request', () => {
    expect(parseImportRequest({ action: 'url', url: 'https://example.com/r' })).toEqual({
      ok: true,
      value: { action: 'url', url: 'https://example.com/r' },
    });
    expect(parseImportRequest({ action: 'url', url: '' }).ok).toBe(false);
  });

  it('parses a photo request, stripping a data-URL prefix and normalising image/jpg', () => {
    expect(
      parseImportRequest({
        action: 'photo',
        image: 'data:image/jpeg;base64,QUJD',
        mediaType: 'image/jpg',
      }),
    ).toEqual({ ok: true, value: { action: 'photo', image: 'QUJD', mediaType: 'image/jpeg' } });
  });

  it('refuses bad photos and unknown actions', () => {
    expect(parseImportRequest({ action: 'photo', image: 'not base64!' }).ok).toBe(false);
    expect(parseImportRequest({ action: 'photo', image: 'QUJD', mediaType: 'image/heic' }).ok).toBe(
      false,
    );
    expect(
      parseImportRequest({ action: 'photo', image: 'A'.repeat(MAX_IMAGE_BASE64 + 4) }).ok,
    ).toBe(false);
    expect(parseImportRequest({ action: 'scan' }).ok).toBe(false);
    expect(parseImportRequest(null).ok).toBe(false);
  });
});

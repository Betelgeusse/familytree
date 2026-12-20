import { decodeState, encodeState } from './google-auth.guard.js';
import { safeReturnPath } from './session.js';

describe('safeReturnPath', () => {
  it('acepta rutas internas', () => {
    expect(safeReturnPath('/t/abc?x=1')).toBe('/t/abc?x=1');
  });

  it.each([undefined, 42, '', 'https://malo.com', '//malo.com', '/\\malo.com', 'javascript:alert(1)'])(
    'rechaza %s',
    (value) => {
      expect(safeReturnPath(value)).toBe('/');
    },
  );
});

describe('OAuth state', () => {
  it('ida y vuelta', () => {
    expect(decodeState(encodeState({ n: 'abc', r: '/t/xyz' }))).toEqual({ n: 'abc', r: '/t/xyz' });
  });

  it('sanea la ruta de regreso', () => {
    expect(decodeState(encodeState({ n: 'abc', r: '//malo.com' }))).toEqual({ n: 'abc', r: '/' });
  });

  it('rechaza basura', () => {
    expect(decodeState('no-es-base64-json')).toBeNull();
    expect(decodeState(undefined)).toBeNull();
    expect(decodeState(Buffer.from('{"r":"/"}').toString('base64url'))).toBeNull();
  });
});

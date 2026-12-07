import en from '../en.json';
import ru from '../ru.json';

function keys(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') {
    return [prefix];
  }
  if (Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, nested]) => keys(nested, prefix ? `${prefix}.${key}` : key));
}

describe('i18n keys', () => {
  it('keeps russian and english keys aligned', () => {
    expect(keys(ru).sort()).toEqual(keys(en).sort());
  });
});

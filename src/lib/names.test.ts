import { splitName } from './names';

describe('splitName', () => {
  it('stacks a first and last name like the wordmark', () => {
    expect(splitName('Ana Ruiz')).toEqual(['Ana', 'Ruiz']);
  });

  it('keeps a single word on one line', () => {
    expect(splitName('Mei')).toEqual(['Mei', '']);
  });

  it('breaks a three-word name where the two lines come out closest in length', () => {
    expect(splitName('María del Carmen')).toEqual(['María', 'del Carmen']);
    expect(splitName('Mary Jane Van Dyke')).toEqual(['Mary Jane', 'Van Dyke']);
  });

  it('handles Cyrillic names and stray spaces', () => {
    expect(splitName('  Олена   Шевченко ')).toEqual(['Олена', 'Шевченко']);
  });

  it('returns two empty lines for an empty name', () => {
    expect(splitName('   ')).toEqual(['', '']);
  });
});

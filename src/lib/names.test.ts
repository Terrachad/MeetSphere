import { splitName, splitTitle } from './names';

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

describe('splitTitle', () => {
  it('breaks a long title into two even lines, after lowercase words too', () => {
    expect(splitTitle('Quarterly planning with the whole design team')).toEqual(['Quarterly planning with', 'the whole design team']);
  });

  it('keeps a one-word title on one line, and two words one each', () => {
    expect(splitTitle('Standup')).toEqual(['Standup', '']);
    expect(splitTitle('Design review')).toEqual(['Design', 'review']);
  });
});

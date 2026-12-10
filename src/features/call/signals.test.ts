import { encodeSignal, readReaction, readState } from './signals';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('signals', () => {
  it('reads back what it sends', () => {
    expect(readState(encodeSignal({ recording: true, hand: false }))).toEqual({ recording: true, hand: false });
    expect(readReaction(encodeSignal({ reaction: '🎉' }))).toBe('🎉');
  });

  it('ignores anything that isn’t a well-formed message', () => {
    for (const junk of ['', 'not json', 'null', '[]', '{"recording":"yes","hand":false}', '{"recording":true}']) {
      expect(readState(bytes(junk))).toBeNull();
    }
    expect(readState(bytes('{"recording":true,"hand":true,"extra":"<script>"}'))).toEqual({ recording: true, hand: true });
  });

  it('accepts only the offered reactions', () => {
    expect(readReaction(bytes('{"reaction":"💩"}'))).toBeNull();
    expect(readReaction(bytes('{"reaction":"<img src=x>"}'))).toBeNull();
    expect(readReaction(bytes('{"reaction":42}'))).toBeNull();
  });
});

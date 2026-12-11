import { CHAT_MAX, encodeSignal, readChat, readReaction, readState } from './signals';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('signals', () => {
  it('reads back what it sends', () => {
    expect(readState(encodeSignal({ recording: true, hand: false, board: true }))).toEqual({ recording: true, hand: false, board: true });
    // Someone on an older page says nothing about a board: none is open.
    expect(readState(bytes('{"recording":false,"hand":true}'))).toEqual({ recording: false, hand: true, board: false });
    expect(readReaction(encodeSignal({ reaction: '🎉' }))).toBe('🎉');
  });

  it('ignores anything that isn’t a well-formed message', () => {
    for (const junk of ['', 'not json', 'null', '[]', '{"recording":"yes","hand":false}', '{"recording":true}']) {
      expect(readState(bytes(junk))).toBeNull();
    }
    expect(readState(bytes('{"recording":true,"hand":true,"extra":"<script>"}'))).toEqual({ recording: true, hand: true, board: false });
  });

  it('reads a chat message, trimmed, and nothing that only looks like one', () => {
    expect(readChat(encodeSignal({ chat: { id: 'a1', text: '  hello  ' } }))).toEqual({ id: 'a1', text: 'hello' });
    expect(readChat(bytes('{"chat":{"id":"a1","text":"   "}}'))).toBeNull();
    expect(readChat(bytes('{"chat":{"id":7,"text":"hi"}}'))).toBeNull();
    expect(readChat(bytes('{"chat":"hi"}'))).toBeNull();
    expect(readChat(bytes(JSON.stringify({ chat: { id: 'a1', text: 'x'.repeat(CHAT_MAX + 1) } })))).toBeNull();
  });

  it('accepts only the offered reactions', () => {
    expect(readReaction(bytes('{"reaction":"💩"}'))).toBeNull();
    expect(readReaction(bytes('{"reaction":"<img src=x>"}'))).toBeNull();
    expect(readReaction(bytes('{"reaction":42}'))).toBeNull();
  });
});

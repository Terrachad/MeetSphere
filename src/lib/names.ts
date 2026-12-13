/**
 * Splits a name into the two lines of a name tag, the way the wordmark stacks MEET over SPHERE.
 * One word stays on one line. Longer names break at the space that keeps both lines closest in length,
 * but never straight after a lowercase particle such as "del" or "van", which belongs with the next word.
 */
export function splitName(name: string): [string, string] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['', ''];
  if (words.length === 1) return [words[0]!, ''];

  const isParticle = (word: string) => word === word.toLowerCase() && word !== word.toUpperCase();
  let best: [string, string] = [words[0]!, words.slice(1).join(' ')];
  let bestCost = Infinity;
  for (let i = 1; i < words.length; i++) {
    const first = words.slice(0, i).join(' ');
    const second = words.slice(i).join(' ');
    const cost = Math.max(first.length, second.length) + (isParticle(words[i - 1]!) ? 1000 : 0);
    if (cost < bestCost) {
      best = [first, second];
      bestCost = cost;
    }
  }
  return best;
}

/**
 * Splits a meeting's title into two lines as even as its words allow. A title is a sentence, not a name, so
 * its lowercase words are ordinary words to break after, not particles to keep with the next.
 */
export function splitTitle(title: string): [string, string] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [words[0] ?? '', ''];
  let best: [string, string] = [words[0]!, words.slice(1).join(' ')];
  for (let i = 1; i < words.length; i++) {
    const split: [string, string] = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    if (Math.max(split[0].length, split[1].length) < Math.max(best[0].length, best[1].length)) best = split;
  }
  return best;
}

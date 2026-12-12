import { shownPeople } from './shown-people';

const people = ['a', 'b', 'c', 'd', 'e'];

describe('shownPeople', () => {
  it('shows everyone when they all fit', () => {
    expect(shownPeople(people, 5, new Map(), [])).toEqual(people);
  });

  it('fills the tiles in the order people came when nobody has spoken', () => {
    expect(shownPeople(people, 3, new Map(), [])).toEqual(['a', 'b', 'c']);
  });

  it('brings in someone off screen who speaks, in the place of whoever spoke longest ago', () => {
    const spoke = new Map([['a', 5], ['b', 1], ['c', 9], ['e', 10]]);
    expect(shownPeople(people, 3, spoke, ['a', 'b', 'c'])).toEqual(['a', 'e', 'c']);
  });

  it('keeps tiles where they are when the people on screen speak', () => {
    const spoke = new Map([['c', 10], ['a', 9]]);
    expect(shownPeople(people, 3, spoke, ['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('gives the tile of someone who left to whoever spoke last', () => {
    const spoke = new Map([['e', 8]]);
    expect(shownPeople(['a', 'c', 'd', 'e'], 3, spoke, ['a', 'b', 'c'])).toEqual(['a', 'c', 'e']);
  });

  it('shows nobody when there is no room', () => {
    expect(shownPeople(people, 0, new Map(), [])).toEqual([]);
  });
});

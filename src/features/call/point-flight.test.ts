import { flyAlongArc } from './point-flight';

describe('flyAlongArc', () => {
  it('settles when it is cut short, so whatever waits on it, such as leaving a call, goes on', async () => {
    const point = document.createElement('i');
    const flight = flyAlongArc(point, { x: 0, y: 0 }, { x: 100, y: 40 }, { duration: 10_000, lift: 20 });
    flight.cancel();
    await expect(Promise.race([flight.finished.then(() => 'settled'), new Promise((r) => setTimeout(() => r('hung'), 200))])).resolves.toBe('settled');
  });

  it('lands at the end when it runs its course', async () => {
    const point = document.createElement('i');
    await flyAlongArc(point, { x: 0, y: 0 }, { x: 100, y: 40 }, { duration: 0, lift: 20 }).finished;
    expect(point.style.transform).toBe('translate(100px, 40px) scale(1)');
  });
});

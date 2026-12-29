import { describe, expect, it } from 'vitest';
import { Input } from '../src/engine/input';

function setup() {
  const target = new EventTarget();
  const input = new Input(target as unknown as Window);
  const key = (type: 'keydown' | 'keyup', code: string) => target.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
  return { input, key };
}

describe('keyboard', () => {
  it('counts a tap that starts and ends between two frames, once', () => {
    const { input, key } = setup();
    input.update(1 / 60);
    key('keydown', 'Enter'); key('keyup', 'Enter');
    input.update(1 / 60);
    expect(input.pressed('a')).toBe(true);
    input.update(1 / 60);
    expect(input.down('a')).toBe(false);
  });

  it('ignores a key held through a scene change until it is released', () => {
    const { input, key } = setup();
    key('keydown', 'Enter'); input.update(1 / 60); input.latch();
    input.update(1 / 60);
    expect(input.pressed('a')).toBe(false);
    key('keyup', 'Enter'); input.update(1 / 60);
    key('keydown', 'Enter'); input.update(1 / 60);
    expect(input.pressed('a')).toBe(true);
  });
});

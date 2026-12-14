import { backAction } from '@/navigation/backAction';

describe('backAction', () => {
  it('goes back when the stack has a previous screen', () => {
    expect(backAction(true)).toBe('back');
  });

  it('replaces the screen when there is nowhere to go back', () => {
    expect(backAction(false)).toBe('replace');
  });
});

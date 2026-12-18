import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { navigation } from './navigation';

const assign = jest.fn();

function setPath(pathname: string): void {
  Object.defineProperty(globalThis, 'location', {
    value: { pathname, assign },
    configurable: true,
  });
}

afterEach(() => {
  assign.mockClear();
});

describe('navigation.goToLogin', () => {
  it('goToLogin_onAnotherPage_loadsLoginWithTheExpiredFlag', () => {
    setPath('/hunts');

    navigation.goToLogin();

    expect(assign).toHaveBeenCalledWith('/login?session=expired');
  });

  it('goToLogin_alreadyOnLogin_doesNotReload', () => {
    setPath('/login');

    navigation.goToLogin();

    expect(assign).not.toHaveBeenCalled();
  });
});

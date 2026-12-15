/**
@jest-environment jsdom
*/
import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react';

import { usePageTitle } from './page-title';

import type { JSX } from 'react';

function Page({ title }: Readonly<{ title?: string }>): JSX.Element {
  usePageTitle(title);
  return <p>page</p>;
}

describe('usePageTitle', () => {
  it('usePageTitle_withPage_prefixesAppName', () => {
    render(<Page title="Administration" />);

    expect(document.title).toBe('Administration - Lootopia');
  });

  it('usePageTitle_withoutPage_usesAppName', () => {
    render(<Page />);

    expect(document.title).toBe('Lootopia');
  });
});

/**
@jest-environment jsdom
*/
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { Button } from './button';
import { SearchBar } from './search-bar';
import { TextField } from './text-field';

describe('TextField', () => {
  it('render_withError_announcesErrorAndLinksItToInput', () => {
    render(
      <TextField
        name="email"
        label="E-mail"
        value=""
        errors={['Adresse invalide.']}
        onChange={jest.fn()}
        onBlur={jest.fn()}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Adresse invalide.');
    expect(screen.getByLabelText('E-mail').getAttribute('aria-describedby')).toBe(alert.id);
  });

  it('render_withoutError_showsNoAlert', () => {
    render(
      <TextField
        name="email"
        label="E-mail"
        value=""
        errors={[]}
        onChange={jest.fn()}
        onBlur={jest.fn()}
      />,
    );

    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Button', () => {
  it('render_asChildLink_doesNotAddTypeAttributeToLink', () => {
    render(
      <Button asChild>
        <a href="/somewhere">Go</a>
      </Button>,
    );

    expect(screen.getByRole('link', { name: 'Go' }).hasAttribute('type')).toBe(false);
  });

  it('render_default_isNonSubmittingButton', () => {
    render(<Button>Ok</Button>);

    expect(screen.getByRole('button', { name: 'Ok' }).getAttribute('type')).toBe('button');
  });
});

describe('SearchBar', () => {
  it('submit_emptyQuery_callsOnSearchWithEmptyString', async () => {
    const onSearch = jest.fn();
    render(<SearchBar label="Rechercher" onSearch={onSearch} />);

    await userEvent.click(screen.getByRole('button', { name: 'Rechercher' }));

    expect(onSearch).toHaveBeenCalledWith('');
  });

  it('change_typing_callsOnQueryChange', async () => {
    const onQueryChange = jest.fn();
    render(<SearchBar label="Rechercher" onSearch={jest.fn()} onQueryChange={onQueryChange} />);

    await userEvent.type(screen.getByRole('searchbox'), 'a');

    expect(onQueryChange).toHaveBeenCalledTimes(1);
  });
});

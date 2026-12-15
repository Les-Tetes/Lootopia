import { useId, useState } from 'react';

import { Button } from './button';
import { Input } from './input';

import type { JSX } from 'react';

export interface SearchBarProperties {
  /**
  Accessible name of the search field, also used as placeholder.
  */
  label: string;
  onSearch: (query: string) => void;
}

export function SearchBar({ label, onSearch }: Readonly<SearchBarProperties>): JSX.Element {
  const inputId = useId();
  const [query, setQuery] = useState('');

  return (
    <form
      role="search"
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(query.trim());
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <Input
        id={inputId}
        type="search"
        placeholder={label}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <Button type="submit">Rechercher</Button>
    </form>
  );
}

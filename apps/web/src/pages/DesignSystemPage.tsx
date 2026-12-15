import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';


import { Button } from '@/components/ui/button';
import { SearchBar } from '@/components/ui/search-bar';
import { ReferenceForm } from '@/features/reference-form/ReferenceForm';
import { api } from '@/lib/api';

import type { ReferenceFormValues } from '@/features/reference-form/reference-form-schema';
import type { JSX } from 'react';

/**
Shows the design system components and the reference form, for the team and the reviews.
*/
export function DesignSystemPage(): JSX.Element {
  const [lastSearch, setLastSearch] = useState<string | null>(null);
  const updateProfile = useMutation({
    mutationFn: async (values: ReferenceFormValues) => {
      await api.request<unknown>('PATCH', '/me', values);
    },
  });

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold">Design system</h1>

      <section aria-labelledby="buttons-title" className="flex flex-col gap-3">
        <h2 id="buttons-title" className="text-xl font-semibold">
          Boutons
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="action">Bouton d'action</Button>
          <Button variant="details">Voir les détails</Button>
          <Button variant="accept">Accepter</Button>
          <Button variant="refuse">Refuser</Button>
        </div>
      </section>

      <section aria-labelledby="search-title" className="flex flex-col gap-3">
        <h2 id="search-title" className="text-xl font-semibold">
          Barre de recherche
        </h2>
        <SearchBar label="Rechercher une chasse" onSearch={setLastSearch} />
        {lastSearch === null ? null : <p aria-live="polite">Recherche : {lastSearch}</p>}
      </section>

      <section aria-labelledby="form-title" className="flex flex-col gap-3">
        <h2 id="form-title" className="text-xl font-semibold">
          Formulaire de référence
        </h2>
        <ReferenceForm onSubmit={updateProfile.mutateAsync} />
      </section>
    </div>
  );
}

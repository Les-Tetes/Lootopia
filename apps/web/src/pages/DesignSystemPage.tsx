import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { SearchBar } from '@/components/ui/search-bar';
import { ReferenceForm } from '@/features/reference-form/ReferenceForm';
import { ApiError } from '@/lib/api-error';
import { usePageTitle } from '@/lib/page-title';

import type { ReferenceFormValues } from '@/features/reference-form/reference-form-schema';
import type { JSX } from 'react';

const SIMULATED_REFUSAL_NICKNAME = 'erreur';

/*
Demo only: nothing is sent to the API. The nickname « erreur » simulates a Problem Details refusal,
to show how API errors are displayed. Real screens pass a call of the API client instead.
*/
async function simulateApiCall(values: ReferenceFormValues): Promise<void> {
  await Promise.resolve();
  if (values.nickname === SIMULATED_REFUSAL_NICKNAME) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Données invalides',
      detail: "Exemple d'erreur renvoyée par l'API.",
      errors: [{ field: 'nickname', message: 'Ce pseudo est déjà pris.' }],
    });
  }
}

function searchStatus(lastSearch: string | null): string {
  if (lastSearch === null) {
    return '';
  }
  return lastSearch === '' ? 'Saisissez un terme à rechercher.' : `Recherche : ${lastSearch}`;
}

/**
Shows the design system components and the reference form, for the team and the reviews.
*/
export function DesignSystemPage(): JSX.Element {
  usePageTitle('Design system');
  const [lastSearch, setLastSearch] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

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
        <SearchBar
          label="Rechercher une chasse"
          onSearch={setLastSearch}
          onQueryChange={() => {
            setLastSearch(null);
          }}
        />
        <p role="status">{searchStatus(lastSearch)}</p>
      </section>

      <section aria-labelledby="form-title" className="flex flex-col gap-3">
        <h2 id="form-title" className="text-xl font-semibold">
          Formulaire de référence
        </h2>
        <p className="text-sm text-muted-foreground">
          Démonstration : rien n'est envoyé à l'API. Le pseudo « {SIMULATED_REFUSAL_NICKNAME} » simule un refus de
          l'API.
        </p>
        <ReferenceForm
          onEdit={() => {
            setIsSaved(false);
          }}
          onSubmit={async (values) => {
            setIsSaved(false);
            await simulateApiCall(values);
            setIsSaved(true);
          }}
        />
        <p role="status">{isSaved ? "Valeurs valides (rien n'a été envoyé)." : ''}</p>
      </section>
    </div>
  );
}

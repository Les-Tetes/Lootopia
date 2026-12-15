import type { JSX } from 'react';

export function HomePage(): JSX.Element {
  return (
    <>
      <h1 className="text-2xl font-bold">Lootopia</h1>
      <p className="mt-2 text-muted-foreground">Plateforme de chasses au trésor géolocalisées.</p>
    </>
  );
}

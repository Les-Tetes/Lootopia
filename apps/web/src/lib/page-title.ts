import { useEffect } from 'react';

const APP_NAME = 'Lootopia';

/**
Sets the browser tab title of the current page (WCAG 2.4.2): « Page - Lootopia », or « Lootopia » alone.
*/
export function usePageTitle(page?: string): void {
  useEffect(() => {
    document.title = page === undefined ? APP_NAME : `${page} - ${APP_NAME}`;
  }, [page]);
}

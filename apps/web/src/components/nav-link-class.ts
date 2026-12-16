/**
Classes of a navigation link; TanStack Router sets `data-status="active"` on the current page link.
*/
export const navLinkClass =
  'flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[status=active]:bg-primary data-[status=active]:text-primary-foreground';

/**
Same links on the dark back-office navigation.
*/
export const navLinkOnDarkClass =
  'flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-nav-foreground hover:bg-nav-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nav-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground';

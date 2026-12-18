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

/**
Links of the player bottom bar (mockup J03): icon above the label, the current page in copper and bold.
*/
export const bottomNavLinkClass =
  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-xs font-medium text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[status=active]:font-bold data-[status=active]:text-accent data-[status=active]:hover:bg-transparent';

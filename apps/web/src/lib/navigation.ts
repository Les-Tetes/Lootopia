/**
Full-page navigations. A full load, not a router navigation: after a refused session, nothing of the previous
user (query cache, page state) stays in memory. An object, so that tests can replace its methods.
*/
export const navigation = {
  /**
  Back to the login screen, which explains that the session ended (`?session=expired`). Nothing to do on the
  login screen itself: reloading it would only loop.
  */
  goToLogin(): void {
    if (location.pathname !== '/login') {
      location.assign('/login?session=expired');
    }
  },
};

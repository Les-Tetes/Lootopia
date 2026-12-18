/**
Full-page navigations. A full load, not a router navigation: after a refused session, nothing of the previous
user (query cache, page state) stays in memory. An object, so that tests can replace its methods.
*/
export const navigation = {
  goToLogin(): void {
    location.assign('/login');
  },
};

// Uses the same host the page was opened from, so teammates on other computers
// (e.g. http://192.168.1.20:4200) reach the backend on THAT machine, not their own 127.0.0.1.
const apiRoot = `${window.location.protocol}//${window.location.hostname}:8000/api/`;

export const environment = {
  production: false,
  /** Base of every API endpoint; requests under it carry the signed-in user's token. */
  apiRoot,
  apiUrl: `${apiRoot}tasks/`,
};

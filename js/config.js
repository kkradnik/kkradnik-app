// Adresa poslužitelja i Google OAuth klijent. Ovo nisu tajne: pristup podacima daje tek prijava.
// Dok su prazni, aplikacija radi kao pregled s izmišljenim podacima.
export const CONFIG = {
  apiUrl: '',    // https://script.google.com/macros/s/…/exec
  clientId: '236502472993-7u0m6bugoh0faptj8243q1penh5vsvmp.apps.googleusercontent.com'
};
export const LIVE = Boolean(CONFIG.apiUrl && CONFIG.clientId);

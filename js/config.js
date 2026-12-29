// Adresa poslužitelja i Google OAuth klijent. Ovo nisu tajne: pristup podacima daje tek prijava.
// Dok su prazni, aplikacija radi kao pregled s izmišljenim podacima.
export const CONFIG = {
  // PRIVREMENO od 29. 12. 2026.: testna baza s izmišljenim podacima. Za povratak ovdje upisati adresu klupske baze:
  // https://script.google.com/macros/s/AKfycbyqV7bEEZZFoIWwUii-PXPVvCwH7_bpTK3B3PJlOh1VoEHPl7c-jMe3jEu4b0iB9G0/exec
  apiUrl: 'https://script.google.com/macros/s/AKfycbyvvkdIIcdWP3n-DHW7lEtCznTvRJ4EzYG0Fn0KCVjFJb_sF7jEBPGQ1fnL5IKDnUM/exec',
  clientId: '236502472993-7u0m6bugoh0faptj8243q1penh5vsvmp.apps.googleusercontent.com'
};
export const LIVE = Boolean(CONFIG.apiUrl && CONFIG.clientId);

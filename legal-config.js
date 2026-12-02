/* Zugzwang – operator details for Impressum, AGB and Datenschutz.
   The person who owns the Stripe account and receives the money must be named here.
   As long as a field still starts with "[", the shop sells nothing with real money. */
window.ZUG_LEGAL = {
  operator: '[Vor- und Nachname]',           // e.g. the Stripe account holder
  street: '[Strasse und Hausnummer]',
  city: '[PLZ und Ort]',
  country: 'Schweiz',
  email: '[Kontakt-E-Mail]',
  phone: '',                                  // optional
  uid: '',                                    // optional: UID / MWST-Nummer, if registered
  court: 'Zürich',                            // place of jurisdiction
  updated: '2. Dezember 2026'
};

// The interface language is remembered between visits. These rounds choose it
// themselves after every load, so their pages always start in Arabic.
// studio.mjs covers the remembered language.
export function startInArabic(browser) {
  for (const method of ["newPage", "newContext"]) {
    const open = browser[method].bind(browser);
    browser[method] = async (...options) => {
      const target = await open(...options);
      await target.addInitScript(() => {
        try {
          localStorage.removeItem("khatt-lang");
        } catch {}
      });
      return target;
    };
  }
  return browser;
}

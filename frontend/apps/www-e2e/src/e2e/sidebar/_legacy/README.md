# Legacy sidebar Cypress (excluded)

This folder is empty on purpose. Mega-specs that lived here were rewritten
into short specs under `../list/`, `../order-book/`, and `../information/`.

`excludeSpecPattern: ['**/sidebar/_legacy/**']` remains in `cypress.config.ts`
so nothing here is run if a file is reintroduced by mistake.

Do not un-exclude this folder to “make green.”

# Orbit visual reference

The active UI now follows the user-supplied `orbit-mail-template` reference. This supersedes the former yellow/brown Mailchimp visual direction in older design notes.

- Neutral surfaces, subtle borders, compact navigation, rounded controls, and Geist typography.
- Shared colors and component slots remain in `docs/tokens.css`; shared styles are loaded from `src/app/globals.css`.
- `AdminShell` owns sidebar collapse and light/dark preferences. Preferences persist in local storage. Mobile uses a labeled icon rail; tables scroll inside their own containers.
- Existing authenticated routes, forms, data and campaign actions are retained. Create campaign links to the existing editor.
- Geist font files are served locally from `public/fonts/geist`. The supplied template license is retained alongside them.
- `orbit-mail-template` is a reference project, excluded from application type checking. Its own dependencies are not required by the running app.

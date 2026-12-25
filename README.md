# Gym log

A small phone app for a family to log gym weights, reps and sets, machine by machine.

It runs as a web page that installs to the home screen. Shared data lives in a Firebase project. Each family joins with a link that carries a long private code, and the database rules only allow access with that code.

- `index.html`: the app.
- `src/fb.js`: Firebase sign in, family code, photos and downloads. `npm run build` bundles it into `fb.js` and the `lib-*.js` files.
- `config.js`: the Firebase project's web settings, which are not secret.
- `sw.js`: keeps the app working with weak signal.

No one's weights are stored in this repository.

To fix a saved entry, open the machine and tap the pencil next to the entry in the history. You can change the weight, reps, sets and date.

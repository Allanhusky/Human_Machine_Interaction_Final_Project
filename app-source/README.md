# Aster Mail source

The complete application is in `dist/`. The portable entry point for direct opening is `../Aster_Mail.html`. See the [main README](../README.md) for access and installation steps, device and permission requirements, target users, step-by-step workflows, data behavior and portability details.

Public website: [Open Aster Mail](https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/). No login, username, password or GitHub account is required for visitors.

For offline use, open `../Aster_Mail.html` in a desktop browser. For a local web address, run `npm start` and open the URL printed in the terminal. See the main README for deployment update steps.

Use Node.js 24 LTS (version 24.15 or later within the 24.x series) for the following commands. Opening the portable HTML itself only requires a modern browser.

| Command | Purpose | Dependency installation needed |
| --- | --- | --- |
| `npm start` | Serve `dist/` on the local address printed in the terminal | No |
| `npm run standalone` | Generate `dist/standalone.html` | No |
| `npm run build:portable` | Generate `dist/standalone.html` and update `../Aster_Mail.html` | No |
| `npm ci` | Install the locked test dependencies | Internet access or a populated npm cache |
| `npm test` | Run the automated tests | Run `npm ci` first |

Edit `dist/index.html`, `dist/styles.css` and the JavaScript modules in `dist/`, then run `npm run build:portable` to update the portable application. Avoid editing generated standalone HTML directly.

The server and build scripts use Node.js built-in modules and resolve filesystem paths from their own locations. No absolute development path, hosting configuration or credentials are required.

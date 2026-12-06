# Aster Mail

## Access and startup

Open [https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/](https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/) in a desktop browser. No login, GitHub account, username or password is required. The inbox opens directly with 24 messages.

The repository's `index.html` is self-contained. It can also be downloaded and opened locally in a browser without an internet connection or installation. External registration and course links need internet access.

## Devices and requirements

The application is intended for desktop and laptop computers on Windows, macOS or Linux, with a keyboard and mouse or trackpad. Use a current Chrome, Edge, Firefox or Safari browser with JavaScript enabled. A viewport of 1440 by 900 pixels or larger is recommended. Browser storage retains progress when available; calendar exports download ICS files. No camera, microphone, location or live mailbox permission is needed.

## Users and scenarios

University students use Aster Mail to review course deadlines, optional invitations and recruitment messages. They can verify details, track checklists, export reminders, correct suggestions with a preview and Undo, and prepare clarification drafts. This version uses a fixed sample mailbox. Replies and delivery states are simulated locally; no external email, submission, registration or payment is performed.

## Core walkthrough

1. Open the website and search for `Machine Learning`.
2. Select **Machine Learning · Final Project Part II Released**.
3. Choose **Review key details**, then review the deadline, file name and submitter.
4. Choose **Confirm these details**. **Details confirmed** appears, while the checklist remains unchecked.
5. Scroll to **Your checklist** and check an item independently.
6. Under **Dates and reminders**, export the submission deadline using **Add to calendar**.

The expected result is confirmed information, separately tracked checklist progress and a downloaded reminder. No coursework is submitted automatically.

## Hosting updates

GitHub Pages publishes the root of `main`. To update the website, replace `index.html` with the latest self-contained application HTML and keep `.nojekyll`. Commit and push the changes, then check the Pages deployment result. Updating the repository requires maintainer access; viewing the application does not.

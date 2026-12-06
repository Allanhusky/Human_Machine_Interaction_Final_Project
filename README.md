# Aster Mail

Aster Mail is a browser application for reviewing university emails and deciding what to do next. This package includes the complete development source and a self-contained HTML file. All application content and instructions are in English.

## 1 Access and startup

**Online entry point:** [https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/](https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/)

**Offline entry point:** Extract `HCI_final.zip`, then open `HCI_final/Aster_Mail.html` in a browser. Keep this file available for presentations so the application can also run without network access.

### Option A Open the public website

**Website:** [https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/](https://allanhusky.github.io/Human_Machine_Interaction_Final_Project/)

**Hosting:** GitHub Pages, using the project's existing public repository.

**Login information:** No login is required. Visitors do not need a GitHub account, username, password, university account or API key.

1. Open the website in a desktop browser with an internet connection.
2. The inbox opens directly with 24 messages and the first message selected.
3. Follow a core workflow in Section 4.

This address was verified to return the application without authentication from the deployment environment. Network policies can still vary between computers. If the address cannot be reached on the presentation computer, use Option B or Option C.

### Option B Open the offline HTML file

**File:** `Aster_Mail.html` in the top level of `HCI_final/`.

**Installation:** None. Node.js and a local server are not required for this option.

1. Copy the `HCI_final` folder to the computer. If using `HCI_final.zip`, extract it first.
2. Double-click `Aster_Mail.html`.
3. If the file opens in a text editor, right-click it and select **Open with**, then choose a browser.
4. The inbox opens directly. No login or internet connection is required for the application itself.

The file contains its own scripts, styles, message data and icons. It can also be copied and opened on its own. Mailbox interactions, checklists, drafts, corrections, local replies and calendar exports work offline. External registration forms and course websites need internet access when opened.

### Option C Run the source with a local server

Use this option to work on the source or when the browser's device policy prevents opening local HTML files.

1. Install **Node.js 24 LTS**, version **24.15 or later within the 24.x series**, from [the official Node.js download page](https://nodejs.org/en/download). npm is included with Node.js. This installation step needs internet access; running the application afterwards does not.
2. Extract the package and open a terminal in the `HCI_final` folder.
3. Check that Node.js and npm are available, then start the application:

   ```sh
   node --version
   npm --version
   cd app-source
   npm start
   ```

4. Open the URL printed in the terminal, normally `http://127.0.0.1:5173/`. If the port is occupied, the server tries the next available port; use the URL it prints.
5. Keep the terminal open while using the application. Press `Ctrl+C` to stop the server.

No login, API key or environment file is required. Starting the server does not require `npm install`; the runtime uses only Node.js built-in modules. The application can be started from any folder location without changing source paths.

## 2 Intended devices and requirements

| Item | Requirement or intended use |
| --- | --- |
| Primary device | Desktop or laptop computer with a keyboard and mouse or trackpad. |
| Operating system | Windows, macOS or Linux with a current desktop browser. There is no OS-specific application installer. |
| Browser | A current version of Chrome, Edge, Firefox, or Safari on macOS, with JavaScript enabled. |
| Display | A viewport of 1440 by 900 pixels or larger is recommended for the three-pane layout. Smaller screens reflow, but a desktop or laptop is the intended use and presentation device. |
| Mobile devices | Phones are not the primary target; use a computer for the walkthroughs below. |
| Network | Required for the public website and external links. Not required for the standalone HTML or the local application after Node.js is installed. |
| Storage | Browser local storage is used to retain progress. If storage is blocked, the application still works for the current visit and displays a warning. |
| Downloads | Allow the `.ics` file download if the browser asks when exporting a calendar reminder. |
| Other permissions | No camera, microphone, location or real mailbox access is required. Opening the standalone HTML does not require administrator permission. Installing Node.js may require permission under the computer's OS policy. |
| Development runtime | Node.js is needed only for the local server, rebuilding and automated tests. It is not needed to open the standalone HTML or an accessible hosted copy. |

## 3 Target users and usage scenarios

**Target users:** University students who receive course announcements, project deadlines, optional campus invitations and recruitment messages.

**Typical scenario:** A student checks email between classes or before a deadline. They need to identify required work, decide whether an invitation applies to them, and ask for clarification when two instructions conflict. They should be able to review the message without losing sight of its suggested action.

Students can use Aster Mail to:

- Search or filter the mailbox and read the selected message.
- Review important dates and requirements before confirming their understanding.
- Track checklist progress separately from information confirmation.
- Export event or deadline reminders as calendar files.
- Correct an inappropriate to-do suggestion, preview its scope and undo the correction.
- Create a scoped preference with a context and expiry, then review or turn it off in **Rules**.
- Prepare, edit, save and resume a clarification draft, then review a locally recorded reply in **Sent**.

This version uses a fixed sample mailbox of 24 messages. It does not connect to a live email account. Replies and delivery states are simulated locally; using the application does not send external email, submit coursework, register for an event or make a payment.

## 4 Step-by-step core workflows

The inbox is on the left, the selected message or draft is in the center, and the **Action assistant** is on the right. Scroll the center pane to reach checklists and calendar controls below a long message.

For a repeatable walkthrough, optionally choose **Reset** and then **Reset activity**. This clears saved drafts, replies, checklist progress, corrections and rules while keeping all 24 messages. Before searching, select **All categories** and **All mail** so an earlier filter does not hide the message.

### Workflow A Review a deadline and track progress

**Flow:** Open application -> Search -> Open project email -> Review key details -> Confirm details -> Update a checklist -> Export a reminder.

1. Open the application using any option in Section 1.
2. Enter `Machine Learning` in **Search your mail**. Select **Machine Learning · Final Project Part II Released**.
3. Read the message and the suggested action. The sample message asks one group member to submit `part2-analysis.zip` by **December 11, 2026 at 23:59**.
4. In the Action assistant, choose **Review key details**. Review the deadline, file name, submitter and workstation booking information.
5. Choose **Confirm these details**. The assistant displays **Details confirmed**. The checklist remains unchecked: confirming information does not complete the submission.
6. Scroll to **Your checklist**. Check an item that you have completed. Its checkmark and the checked count change independently of the confirmation state, for example from `0/4 checked` to `1/4 checked`.
7. Scroll to **Dates and reminders**. Find **Machine Learning Part II submission deadline** and choose its **Add to calendar** button. Allow the `.ics` download if prompted. The button changes to **Export again**.

**Expected result:** The details are confirmed, the selected checklist item is tracked, and a calendar reminder file is downloaded. No assignment is submitted automatically.

### Workflow B Correct an optional invitation and undo it

**Flow:** Open invitation -> This is not my to-do -> Current email only -> Preview correction -> Confirm correction -> Suggestion removed -> Undo correction.

1. Clear the previous search and search for `Board Game`.
2. Open **Harmonia GoodGame House · Board Game Corner, Session 21**.
3. In the Action assistant, choose **This is not my to-do**.
4. Keep the default **Current email only** scope and choose **Preview correction**.
5. Review the effect, then choose **Confirm correction**. The assistant displays **Suggestion removed**. The email remains in the inbox and the message count stays at 24.
6. Choose **Undo correction**. The suggestion returns without resetting other messages or their progress.

**Expected result:** Only the suggestion for this invitation is removed and restored. No event registration takes place. Choosing **Cancel** before confirmation leaves the suggestion unchanged.

### Workflow C Clarify conflicting dates and resume a saved draft

**Flow:** Open recruitment email -> Compare dates -> Keep pending -> Prepare reply -> Edit and save -> Resume -> Confirm reply -> View Sent.

1. Clear the previous search and search for `Interview and portfolio`. Open the message from **Recruitment Team**.
2. Choose **Check portfolio date**. Compare **Friday 17:00** in the email body with **Thursday 17:00** in the attachment. The second attachment page is marked as unread.
3. Choose **Keep pending** to return to the task view without selecting a deadline.
4. Choose **Prepare clarification reply**. Review the recipient, subject and draft in the center pane.
5. Optionally select **Use revised draft**, then choose **Edit draft text** to edit the actual subject and message.
6. Choose **Save draft and return**, then **Resume saved draft**. The recipient, subject and edited wording are retained. When browser storage is enabled, you can also refresh the page, reopen the same recruitment email and choose **Resume saved draft** again to check that the draft was retained.
7. Choose **Send reply**, review the confirmation and choose **Confirm reply**. The application saves the reply locally.
8. Open **Sent** to read the recorded reply. Return to the recruitment message and check that the portfolio deadline is still pending.

**Expected result:** The edited reply is saved and can be reviewed in Sent. The portfolio and interview tasks remain incomplete, and no external email is sent.

## Folder contents

```text
HCI_final/
  Aster_Mail.html              Self-contained application for direct opening
  README.md                   Setup, portability and usage instructions
  app-source/
    README.md                 Development instructions
    package.json              Commands and development dependency requirements
    package-lock.json         Locked development dependency versions
    server.mjs                Local server using only Node.js built-in modules
    dist/
      index.html              Entry point for HTTP serving
      styles.css              Application styles
      app.js                  Main rendering and interaction logic
      state.js                State, persistence and reply transitions
      mail-data.js            Messages, checklists and event data
      real-mails.js           Reply templates and calendar export
      real-mail-ui.js         Message, task and reply interface
      standalone.html         Generated self-contained application
    scripts/
      build-standalone.mjs    Creates a standalone HTML file
      build-portable.mjs      Rebuilds both standalone copies
    tests/                    State, content and interaction tests
```

## Rebuild the portable HTML

Edit the files in `app-source/dist/`, then run this command from `app-source/`:

```sh
npm run build:portable
```

This rebuilds `app-source/dist/standalone.html` and updates `Aster_Mail.html` in the parent folder. Both files contain the same application. Rebuilding requires Node.js but does not require installing dependencies or connecting to the internet.

To generate only the standalone file inside `dist/`, use `npm run standalone`. Keep application changes in the source modules rather than editing the generated HTML directly.

## Development tests

From `app-source/`, run:

```sh
npm ci
npm test
```

`npm ci` installs the locked development dependencies and needs internet access or an existing npm cache. These dependencies are used for automated tests only. They are not needed to open, serve or rebuild the application.

The checks cover message retention, English content, task and draft state, persistence, correction scope, Undo, reply recovery, calendar dates and the standalone application. Automated DOM tests do not replace visual checks in a real browser.

## Data and application behavior

- The application contains a fixed sample mailbox of 24 messages. It does not connect to a live email account.
- Replies and delivery status are simulated locally. The application does not send external email, submit coursework, register for events or make payments.
- Confirming information does not mark the underlying task complete. Checklist items are tracked separately.
- Drafts, checklist progress, corrections and rules are stored in the current browser when browser storage is available. There is no account or cross-device synchronization.
- Browser storage may be separated by file location, browser, local server port or browsing mode. Copying the folder transfers the application, not your saved activity. If storage is blocked, activity lasts for the current visit only.
- **Reset** clears saved activity after confirmation and keeps all 24 messages.

## Portability

Copy the complete `HCI_final` folder to keep the application and source together. For presentation only, copying `Aster_Mail.html` is sufficient.

The application uses relative asset references, bundled message data and local system fonts. Its standalone file has no external script, stylesheet, font or image dependencies. No hosting account, API key, environment file or original development directory is required. The source can also be served by a normal static web server using `app-source/dist/` as the document root; serve `index.html` over HTTP rather than double-clicking it because it uses JavaScript modules.

## Update the public website

The hosting repository is [Allanhusky/Human_Machine_Interaction_Final_Project](https://github.com/Allanhusky/Human_Machine_Interaction_Final_Project). GitHub Pages publishes the repository root from the `main` branch, with `index.html` as its entry point and `.nojekyll` present.

After changing the development source, run `npm run build:portable` from `app-source/`. Copy the generated `Aster_Mail.html` to the hosting repository as `index.html`, commit the change and push to `main`. GitHub Pages then deploys the update. Check that its deployment succeeds before sharing the updated website.

A maintainer needs write access to update the hosting repository. Visitors do not need an account. The local and offline application remain independent of the hosting service.

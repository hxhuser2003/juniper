# Juniper Patient Directory

A provider-facing take-home for recording and reviewing fictional patients. The directory supports adding records, viewing all required fields, editing details, and finding patients by name or status.

## Run locally

1. Install Node.js 24 or newer, which includes npm.
2. Clone this repository or download and extract its source archive. Open a terminal in the project folder, where `package.json` is located.
3. Install the dependencies, build the browser app, and start the server.

   ```sh
   npm ci
   npm run build
   npm start
   ```

4. Leave that terminal open and visit [localhost:3000](http://127.0.0.1:3000) in your browser. Press **Ctrl+C** in the terminal when you are done.

On first startup, the app creates `data/patients.sqlite` and inserts eight fictional records covering the four statuses. Changes persist across page reloads and server restarts. If port 3000 is already in use, start on a different port with `PORT=3001 npm start` on macOS or Linux, then open [localhost:3001](http://127.0.0.1:3001). On Windows PowerShell, run `$env:PORT = "3001"; npm start`. Set `PATIENT_DB` to use a different database file.

## Try the workflow

1. **View a record.** Select **Amelia Rose Hayes** in Patient records to see the individual name fields, date of birth, status, and full address. Close the record to return to the list.
2. **Add a fictional patient.** Select **Add patient**. In **Name**, enter `Riley` and `Example` as the first and last names. In **Birth date and status**, enter February 28, 2018 and keep **Inquiry**. In **Address**, enter `905 Example Way, Demo City, CA`. Select **Add patient** to save.
3. **Find and edit the new record.** Search for `Riley`, open **Riley Example**, and select **Edit patient**. Change the status to **Active** and select **Save changes**.
4. **Verify persistence.** Reload the page, search for `Riley` again, and select **Active** in the status filter. Confirm that the record still has the updated status. The matching count is just below the search and filter controls. Select **Clear filters** to see the full list again.

## API

| Method | Path | Success |
| --- | --- | --- |
| GET | `/api/patients` | `200` with the list |
| POST | `/api/patients` | `201` with the created record |
| PUT | `/api/patients/:id` | `200` with the updated record |

Create and update take JSON with `firstName`, `middleName`, `lastName`, `dateOfBirth`, `status`, and `address`. Field validation failures return `422` with a message and a map of field errors. An update to an unknown record returns `404`.

## Design decisions

- **React, TypeScript, and Vite.** React keeps the list, status totals, and filters in sync. TypeScript shares the field and status definitions across the app, and Vite builds the UI into static assets.
- **One Node service.** The browser calls a JSON API on the same origin. The reviewer starts one process and the code keeps HTTP routing, validation, and SQL in separate files.
- **SQLite.** The demo needs one table and persists across restarts with a local database file. Node's built-in SQLite module keeps setup free of separate database services or credentials.
- **Patient directory.** Name search and status filters cover the two main ways providers can look up a record in this demo. The detail dialog gives users access to all fields from the directory, including on small screens.
- **Input model.** Middle name is optional, and a single multiline address supports common address formats. The API validates birthdays as calendar dates and the UI displays them consistently across time zones.
- **Status changes.** A new record starts in Inquiry by default and can be set to any of the four requested statuses. The exercise gives no transition rules, so providers can also correct a status directly.
- **Demo scope.** The app binds to the local loopback interface and is designed for fictional data. Using it for real patient records would require authentication, authorization, and an audit trail. Search and counts run against the loaded list, which fits this small demo.

## Tests

```sh
npm test
```

The integration tests exercise the HTTP API and SQLite together. They cover field validation, unknown records, and a create/edit/read cycle across server restarts. Each test uses an isolated database.

# Juniper Patient Directory

A provider-facing take-home for recording and reviewing fictional patients. The directory supports adding records, viewing all required fields, editing details, finding patients by name or status, and importing or exporting CSV files.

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

On first startup, the app creates `data/patients.sqlite` and adds eight fictional starter patients. The optional 36-record sample CSV covers all four statuses and adds to the directory. Existing records are preserved. Changes persist across page reloads and server restarts. If port 3000 is already in use, start on a different port with `PORT=3001 npm start` on macOS or Linux, then open [localhost:3001](http://127.0.0.1:3001). On Windows PowerShell, run `$env:PORT = "3001"; npm start`. Set `PATIENT_DB` to use a different database file.

## Try the workflow

1. **Open the directory.** The initial directory has eight fictional patients. Search by name or status, then open any record to see its birthday, current status, and address.
2. **Import more records.** Open **Import CSV**, select **Use sample CSV**, and choose **Import patients** to add 36 fictional records. The starter records stay in the directory. Run the import again to see the matching rows skipped. Use **Download sample CSV** to get the file, or **Choose CSV file** to upload your own.
3. **Check the duplicate workflow.** Choose **Add patient** and enter Amelia Hayes with the date of birth `2017-04-12`, plus a fictional address. When Juniper flags the possible match, select **View existing** to confirm the record, then **Back to draft** if you want to continue. **Create anyway** requires an explicit click.
4. **Edit and export.** Open a record, select **Edit patient**, change the status, and save. Reload to confirm the change persists, then select **Export CSV** to download the complete directory.

### Try an edit conflict

Open the same patient in two browser windows and select **Edit patient** in both before saving. Make a change and save in the first window. Then make a different change and try to save in the second. Juniper keeps the second draft and lets you review the latest record. Select **Replace draft with latest** to start editing from the latest version.

See [multi-user testing](docs/multi-user-testing.md) for LAN setup and test results.

## CSV format and safety

Export your sheet as **CSV UTF-8 (.csv)** before uploading. If you open the sample in a spreadsheet editor and save a new copy, export it as CSV UTF-8 and keep the birth dates in `YYYY-MM-DD` format. Use the sample's six headers: First name, Middle name, Last name, Date of birth, Status, and Address. Use one of the four supported statuses. The middle-name column can be blank. Names support Unicode characters. Extra whitespace is normalized on save, and manual entry asks for confirmation when a name field contains an internal space. Keep the file within 256 KB and 250 records.

Validation happens before the transaction. If any record is invalid, fix the indicated CSV row and retry. Imports skip case-insensitive first-name, last-name, and date-of-birth matches, including matches within the same file. Manual entry lets a provider explicitly override this possible match because two different people can share a name and birthday.

Patient values are bound through SQL parameters. CSV exports quote every cell, escape embedded quotes, and add a visible `Text: ` prefix to values that spreadsheet programs could interpret as formulas. That prefix affects the downloaded value only.

## Assumptions

- **Patient information.** First name, last name, date of birth, status, and address are required. Middle name is optional. Date of birth is a calendar date, and an address can span multiple lines.
- **Status workflow.** New patients default to Inquiry. Staff can set or correct any of the four requested statuses because the exercise does not specify a required transition order.
- **Patient identity.** A first name, last name, and date of birth can suggest a possible duplicate. Each record has its own ID. Staff can confirm a manual addition, and bulk imports skip matches to avoid adding the same records on a retry.

## API

| Method | Path | Success |
| --- | --- | --- |
| GET | `/api/patients` | `200` with the list |
| POST | `/api/patients` | `201` with the created record |
| POST | `/api/patients/import` | `201` with created records and skipped count |
| GET | `/api/patients/export` | `200` with the full directory as CSV |
| PUT | `/api/patients/:id` | `200` with the updated record |

Create and update take JSON with `firstName`, `middleName`, `lastName`, `dateOfBirth`, `status`, and `address`. Field validation failures return `422` with a message and a map of field errors. A PUT request also carries the last-read `version`. A successful write increments the version. A stale write returns `409` with the current record and leaves the database unchanged. An update to an unknown record returns `404`. A possible match during manual creation returns `409` with the matching records. The user can acknowledge those record IDs as `confirmedMatchIds` on the next create request. Use `confirmedNameSpacing: true` to acknowledge intentional spaces during manual creation or editing. Import accepts a JSON object with a `csv` string.

## Design decisions

- **React, TypeScript, and Vite.** React keeps the list, status totals, and filters in sync. TypeScript shares the field and status definitions across the app, and Vite builds the UI into static assets.
- **One Node service.** The browser calls a JSON API on the same origin. The reviewer starts one process and the code keeps HTTP routing, validation, and SQL in separate files.
- **SQLite.** The demo needs one table and persists across restarts with a local database file. Node's built-in SQLite module keeps setup free of separate database services or credentials.
- **Patient directory.** Name search and status filters cover the two main ways providers can look up a record in this demo. The detail dialog gives users access to all fields from the directory, including on small screens.
- **Date handling.** The API validates birthdays as calendar dates and the UI displays them consistently across time zones.

## Tests

```sh
npm test
```

The integration tests exercise the HTTP API and SQLite together. They cover field validation, unknown records, a create/edit/read cycle across server restarts, CSV quoting and export safety, atomic import validation, duplicate confirmation, and concurrent update conflicts. Each test uses an isolated database.

## How Juniper evolved

1. **Basic patient directory.** I first got the end-to-end demo working. A provider could enter a fictional patient's information, save it through the API, and open the record from the directory.
2. **Where patient data is stored.** The API saves records in a local SQLite file at `data/patients.sqlite` by default, so they survive browser refreshes and server restarts. A fresh database starts with eight fictional patients, and the SQLite file is excluded from Git.
3. **CSV import and where exports go.** I added an optional 36-record sample and a way to upload a CSV in bulk. **Export CSV** downloads the full directory as `juniper-patients.csv` to the location chosen by the browser.
4. **Prevent SQL and spreadsheet injection.** Patient values are passed to SQL as bound parameters. The server validates the full CSV before writing the batch in a transaction, and the exporter adds a text prefix to cells that spreadsheets could interpret as formulas.
5. **Catch extra spaces in names.** The app trims leading and trailing whitespace and collapses repeated spaces. Manual entry asks the provider to confirm internal spaces so a typo like `and rew` can be corrected while a name like `Mary Jane` stays valid.
6. **Handle two people editing the same record.** Each save carries the version the provider opened. SQLite checks it as part of the update, and the second provider keeps their draft if someone else saves first.
7. **Handle concurrent visits and plan for more traffic.** A single Node service handled 75 of 75 local test visits in three waves of 25 concurrent visitors. If traffic grows, I would add API pagination, measure response times and database contention, and consider an AWS load balancer in front of multiple app instances backed by RDS PostgreSQL. [Local test details](docs/multi-user-testing.md)

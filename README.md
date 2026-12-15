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

## Share a fictional demo on a trusted local network

By default the server listens on the local computer only. For a shared demo on a trusted LAN, start a separate instance with its own fictional database. Replace the example private IP with the host computer's LAN IP.

```sh
HOST=192.168.1.20 PORT=3101 PATIENT_DB=data/shared-demo.sqlite npm start
```

Other devices on the same network can open `http://192.168.1.20:3101`. A firewall or network configuration may prevent devices from connecting. This demo has no sign-in and is for fictional records. Keep it on the trusted LAN.

To try an edit conflict, open the same record in two browser windows before either one saves. Save in one and then try to save in the other. The second window keeps its draft and lets you review the latest record. Choose **Replace draft with latest** only when you want to start from the latest values.

See [multi-user testing](docs/multi-user-testing.md) for the observed results and limits.

## CSV format and safety

Export your sheet as **CSV UTF-8 (.csv)** before uploading. If you open the sample in a spreadsheet editor and save a new copy, export it as CSV UTF-8 and keep the birth dates in `YYYY-MM-DD` format. Use the sample's six headers: First name, Middle name, Last name, Date of birth, Status, and Address. Use one of the four supported statuses. The middle-name column can be blank. Names support Unicode characters. Extra whitespace is normalized on save, and manual entry asks for confirmation when a name field contains an internal space. Keep the file within 256 KB and 250 records.

Validation happens before the transaction. If any record is invalid, fix the indicated CSV row and retry. Imports skip case-insensitive first-name, last-name, and date-of-birth matches, including matches within the same file. Manual entry lets a provider explicitly override this possible match because two different people can share a name and birthday.

Patient values are bound through SQL parameters. CSV exports quote every cell, escape embedded quotes, and add a visible `Text: ` prefix to values that spreadsheet programs could interpret as formulas. That prefix affects the downloaded value only. The demo starts on the local loopback interface by default and can be shared on a trusted LAN with an explicit host setting.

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

- **Make the data workflow easy to try.** I started with manual entry and a persistent SQLite database, then added eight fictional starter records and an optional 36-record CSV. A possible name-and-birthday match prompts a review during manual entry because two patients can share those details.
- **Protect data at the API and CSV boundaries.** I bound patient values as SQL parameters, validated every CSV row before writing the batch in a transaction, and neutralized formula-like values in exports. These checks protect both the database and the spreadsheet workflow.
- **Protect edits from being overwritten.** I added a version to each record and made SQLite check it as part of the update. If someone else saves first, Juniper keeps the second user's draft and shows the latest record for review.
- **Measure shared access before changing the architecture.** All 75 visits completed in a [local HTTP test](docs/multi-user-testing.md) that ran in three waves of 25 concurrent visitors. If traffic grows, I would start with API pagination and measure response times and database contention, then consider an AWS load balancer in front of multiple app instances backed by RDS PostgreSQL.

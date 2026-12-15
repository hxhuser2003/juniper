# Multi-user demo test results

## Sharing the demo

Juniper listens on localhost by default. To share the fictional demo on a trusted LAN, build the app and run the following command from the project folder on macOS or Linux. Replace the example `HOST` with the host computer's private LAN IP. `PORT` sets the listening port, and `PATIENT_DB` selects a separate SQLite file for the shared demo.

```sh
HOST=192.168.1.20 PORT=3101 PATIENT_DB=data/shared-demo.sqlite npm start
```

Other devices on the same network can visit `http://192.168.1.20:3101`. All connected browsers read and write the same SQLite data through the API. Local firewall or network rules may affect access. Use fictional records on a trusted network because the demo has no sign-in.

## Results

| Check | Setup | Result |
| --- | --- | --- |
| Concurrent directory visits | 25 simulated HTTP visitors per wave, 3 waves. Each fetched HTML, the JS and CSS bundles, and 8 fictional patients through the LAN address. | 75 of 75 visits completed. The local HTTP p95 was approximately 49 ms. |
| Concurrent update API | Two requests submitted edits with the same starting version. | Exactly one write succeeded. The other returned HTTP 409 with the current record. A new request using the reviewed version could save. |
| Edit conflict in the browser | Two independent English-language Chromium instances opened the same record before either saved. | The second save was rejected, its draft stayed intact, and the user could review and load the latest record before retrying. After refreshing, the first browser could see both changes. |
| Existing SQLite data | Restarted the three local previews with the new version field. | Existing nonempty databases kept all original record fields. The previous empty database received the normal 8 starter records. All records began with version 1. |
| Build and integration tests | Ran the production build followed by the Node API test suite. | Build passed and 7 of 7 tests passed. |

## Why the conflict check works

The browser sends the record version it loaded. SQLite updates the row and increments its version in one SQL statement only if the ID and current version both match. When a second save arrives with the old version, the condition matches no rows. The API returns the newer record for review.

## Scope

The LAN-address test ran from the host computer. Access from a second physical device has not been verified and may depend on the network or firewall. The timing covers HTTP responses only. It excludes browser rendering and does not establish internet or production capacity. The demo does not have authentication or real-time updates. A production deployment would need access controls and monitored infrastructure.

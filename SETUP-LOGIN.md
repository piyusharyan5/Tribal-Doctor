# Login setup (Firebase)

1. Create a project at https://console.firebase.google.com
2. **Authentication** > Get started > Sign-in method > enable **Google**.
3. **Firestore Database** > Create database (production mode).
4. Firestore > **Rules**: paste everything from `firestore.rules`, then **Publish**.
5. Project settings > Your apps > add a **Web app**. Copy the config values into `firebase-config.js`.
6. Add each teacher: Firestore > Data > Start collection `teachers`.
   The **Document ID is the teacher's Google email, in lowercase**. Add any field, e.g. `name`.
7. Run the site from the `backend` folder with `uvicorn main:app`, then open
   http://localhost:8000 (use `localhost`, not `127.0.0.1`). Opening the files by double-click will not work.
8. When you publish online, add your domain under Authentication > Settings > Authorized domains.

## Who can do what
| | Student | Teacher |
|---|---|---|
| Site pages | yes | yes |
| Own panel | student.html | teacher.html |
| See all students, block or unblock | no | yes |

Anyone with a Google account can register as a student. A teacher can block them.

## Limits
The page lock runs in the browser. It stops ordinary visitors, but the HTML files can still be
downloaded directly, and are readable if the repository is public. Do not put private material
(marks, answer keys, personal data) in HTML or JSON files. Keep it in Firestore with a rule for it.
The plant and medicine APIs in `backend/` do not check logins.

## New pages
Add `<script src="guard.js"></script>` in the `<head>` of every new private page.

# group81-project3

Bubble tea POS system (CSCE 331 Project 3, Group 81).

Live site: https://csce331-project3-squad81.onrender.com/

## Tech Stack

- **Frontend:** JavaScript, HTML, CSS
- **UI framework:** React with React Router
- **Build tool:** Vite
- **Backend:** Node.js and Express
- **Database:** PostgreSQL 
- **Version control:** GitHub (class organization)
- **Web host:** Render

## Interface Views

| Route | View |
|---|---|
| `/` | Portal Hub (links to all other views) |
| `/manager` | Manager Dashboard |
| `/cashier` | Cashier Screen |
| `/kiosk` | Customer Kiosk |
| `/kitchen` | Kitchen Display |

Only the Portal Hub links to the other views.

## How to Run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file in the project root with the database credentials:
   ```
   PSQL_USER=
   PSQL_HOST=
   PSQL_DATABASE=
   PSQL_PASSWORD=
   PSQL_PORT=
   ```

### Google staff sign-in

Open the Cashier screen, select **Sign in**, then select **Continue with Google**
on the hosted Auth0 login page. Successful sign-in returns to Cashier.

In the Auth0 Dashboard, open **Authentication → Social → Google** and enable the
`google-oauth2` connection for the SPA used by this project. Configure the connection
with your Google OAuth web client ID and secret in Auth0. In Google Cloud, set the
authorized redirect URI to `https://<Auth0 domain>/login/callback`. Keep the Google
secret in Auth0. In the Auth0 SPA settings, allow the app's localhost and Render
origins as callback URLs, logout URLs, and web origins.

Staff access uses the exact Auth0 user ID from the Google sign-in (usually
`google-oauth2|…`). After the user signs in and appears in **User Management → Users**,
provision that ID in `staff_accounts.auth_subject` with the intended staff role.
For grading, do this for `reveille.bubbletea@gmail.com` and verify their sign-in on
Render. If the Google OAuth app is in testing mode, add that account as a test user.

### Development

Run both the backend and the frontend dev server with one command:

```bash
npm run dev
```

Open http://localhost:3001. This starts:

- **Vite** on port 3001 to serve the React app with fast refresh during development.
- **Express** on port 3000 to provide the `/api` endpoints and connect to PostgreSQL.

Both are needed because the React app is served by Vite during development, while its API requests are handled by Express. Vite proxies `/api` requests to Express. In production, `npm run build` creates the React assets and Express serves those assets as well as the API, so only `npm start` is needed.

### Production build

```bash
npm run build   # builds React into dist/
npm start       # serves everything on http://localhost:3000
```

### Deploying to Render

- Build Command: `npm install --include=dev && npm run build`
- Start Command: `npm start`
- Add the `PSQL_*` variables under Environment.

## Project Structure

```
src/
  main.jsx        React entry point
  App.jsx         Routes
  pages/          One file per interface view, plus pages.css
index.html        HTML entry for Vite
index.js          Express server and API routes
vite.config.mjs
```

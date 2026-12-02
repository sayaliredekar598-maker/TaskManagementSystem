# Full-Stack Task Management System

## Project Overview
A Full-Stack Task Management System developed using Angular, Python Django REST Framework, and MySQL. It allows users to create, view, update, filter, and manage tasks through a dashboard.

## Technologies Used
- **Frontend:** Angular 21, TypeScript, HTML, CSS
- **Backend:** Python, Django 5.2, Django REST Framework
- **Database:** MySQL 8
- **API Communication:** REST API, Angular HttpClient
- **Version Control:** Git and GitHub

## Features
- User management page for Admins: see all accounts, create employee logins, edit, deactivate / reactivate them and reset passwords
- Sign-in with username and password (JWT); every page and API endpoint requires a signed-in user
- Dashboard: totals, overdue count, completion donut, priority breakdown, recent tasks
- Tasks page: search, status tabs, priority filter and sorting
- Create, edit, and soft delete tasks (with a confirmation dialog)
- Task status (To Do, In Progress, Done), priority (Low to Critical), assignee and due date
- Overdue highlighting for unfinished tasks past their due date
- Light and dark themes (remembers your choice), responsive layout down to phone width
- Live multi-user notifications: when anyone creates, edits or deletes a task, everyone else sees who did what (the signed-in user) within seconds (toast, bell with unread count and history), and their lists refresh automatically
- Toast notifications and accessible dialogs (keyboard, focus and screen-reader friendly)
- Backend validation and consistent error responses
- MySQL database integration

## Project Structure
```text
TaskManagementSystem/
├── backend/
│   ├── config/
│   ├── tasks/
│   ├── .env.example
│   ├── requirements.txt
│   └── manage.py
├── frontend/
│   ├── src/
│   ├── package.json
│   └── angular.json
├── .gitignore
└── README.md
```

## Backend Setup

1. Open a terminal and navigate to the backend folder:

   `cd backend`

2. Create a virtual environment:

   `python -m venv venv`

3. Activate it:

   `venv\Scripts\activate`

4. Install dependencies:

   `python -m pip install -r requirements.txt`

5. Create a MySQL database named `task_management_db`.

6. Copy `.env.example` to `.env` and fill in your values (`DB_PASSWORD`, `SECRET_KEY`, ...).
   To try the app without MySQL, set `DB_ENGINE=sqlite`.

7. Apply migrations:

   `python manage.py migrate`

8. Create the first account (it gets the **Admin** role):

   `python manage.py createsuperuser`

9. Start the backend server:

   `python manage.py runserver`

Backend URL: http://127.0.0.1:8000/

API URL: http://127.0.0.1:8000/api/tasks/

## Frontend Setup

1. Open another terminal and navigate to the frontend folder:

   `cd frontend`

2. Install dependencies:

   `npm install`

3. Start Angular:

   `npx ng serve`

The API URL is configured in `frontend/src/environments/` (development: `http://127.0.0.1:8000/api/tasks/`; production builds use `/api/tasks/`).

## Using it from several computers
The frontend calls the API on the same host it was opened from, so teammates can simply open `http://<server-ip>:4200`. On the server machine: add the IP to `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS` in `backend/.env` (see `.env.example`), then run `python manage.py runserver 0.0.0.0:8000` and `npx ng serve --host 0.0.0.0`.

## Signing in
Opening the app shows the login page; the dashboard, tasks, contacts and leads are only reachable after signing in, and you are returned to the page you asked for.

- **Accounts.** The first account comes from `python manage.py createsuperuser` (role *Admin*). An Admin adds teammates (role *Employee*) on the **Users** page (sidebar → Admin → Users): it lists every account and has an *Add employee* form. Each account can be edited (name and email; the username is fixed) and deactivated or reactivated. A deactivated user is signed out and cannot sign in, but their tasks and history are kept; accounts are never deleted. Admins cannot deactivate themselves. An Admin can also reset any account's password (key icon): they set or generate a new one and hand it over, and every session signed in with the old password ends immediately. The password is set there and handed to the employee by the Admin; nothing is emailed. There is no self-registration.
- **Tokens.** Login returns a 30-minute access token and a 7-day refresh token. The frontend sends the access token with every API call and renews it silently; when the refresh token is no longer accepted the user is asked to sign in again.
- **Keep me signed in.** Ticked: the session is stored in `localStorage` and survives closing the browser. Unticked: it is stored in `sessionStorage` and ends with the tab.
- **Protection.** Login attempts are limited to 10 per minute per IP address (`LOGIN_THROTTLE_RATE` in `.env`). Tokens are signed with `SECRET_KEY`, so set a long random value (32+ characters) in `backend/.env`.

## Live notifications
Changes are attributed to the signed-in user. Each browser also sends a random `X-Client-Id`, so you are never notified about your own changes. The app checks the change feed every 3 seconds (paused in background tabs).

## Tests

- Backend: `cd backend && DB_ENGINE=sqlite python manage.py test`
- Frontend: `cd frontend && npx ng test --watch=false`

Frontend URL: http://localhost:4200/

## API Endpoints

All endpoints except login and token refresh need an `Authorization: Bearer <access token>` header.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/accounts/login/` | Sign in with `{username, password}`; returns `access`, `refresh`, `username`, `name`, `email`, `role` |
| POST | `/api/accounts/token/refresh/` | Exchange `{refresh}` for a new `access` token |
| GET | `/api/accounts/me/` | The signed-in user |
| GET | `/api/accounts/users/` | Admin only: list all accounts |
| POST | `/api/accounts/users/` | Admin only: create an Employee account (`username`, `email`, `password`, optional `first_name`, `last_name`); `/api/accounts/employees/create/` is the same |
| PATCH | `/api/accounts/users/<id>/` | Admin only: edit `first_name`, `last_name`, `email`, or set `is_active` to deactivate / reactivate |
| POST | `/api/accounts/users/<id>/reset-password/` | Admin only: set a new `password` for the account; its existing tokens stop working |
| GET | `/api/tasks/` | List tasks |
| GET | `/api/tasks/<id>/` | Retrieve a task |
| POST | `/api/tasks/` | Create a task |
| PUT / PATCH | `/api/tasks/<id>/` | Update a task |
| DELETE | `/api/tasks/<id>/` | Soft-delete a task (only tasks with status Done) |
| GET | `/api/tasks/summary/` | Get task summary (`?today=YYYY-MM-DD` = the user's local date, used for the overdue count) |
| GET | `/api/tasks/activity/` | Change feed (`?after=<id>` or `?limit=<n>`) used for live notifications |

### Filtering, search and sorting
Query parameters on `GET /api/tasks/`:

- `?search=roadmap` matches title, description or assignee
- `?ordering=due_date` (also `-due_date`, `created_date`, `-created_date`, `title`, `-title`)

- `/api/tasks/?status=To%20Do`
- `/api/tasks/?priority=High`

Invalid filter values return `400`. Errors share one shape: `{ "success": false, "message": "...", "errors": {...} }`.

## Database
The project uses MySQL. Django ORM is used for task operations, and raw SQL GROUP BY queries are used for the dashboard summary.

## Notes
- Do not commit the actual `.env` file or database passwords.
- Use `.env.example` as a reference for environment configuration.
- Ensure MySQL is running before starting the Django backend.

## Author
Developed as a Full-Stack Task Management assignment.
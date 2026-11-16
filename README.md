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
- Create, view, and update tasks
- Soft delete tasks
- Task status: To Do, In Progress, Done
- Task priority: Low, Medium, High, Critical
- Filter tasks by status and priority
- Dashboard summary grouped by status and priority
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

6. Create a `.env` file in the backend folder and add:

   `DB_PASSWORD=your_mysql_password`

7. Apply migrations:

   `python manage.py migrate`

8. Start the backend server:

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

Frontend URL: http://localhost:4200/

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/tasks/` | List tasks |
| GET | `/api/tasks/<id>/` | Retrieve a task |
| POST | `/api/tasks/` | Create a task |
| PUT | `/api/tasks/<id>/` | Update a task |
| DELETE | `/api/tasks/<id>/` | Soft-delete a task |
| GET | `/api/tasks/summary/` | Get task summary |

### Filtering
Tasks can be filtered using query parameters:

- `/api/tasks/?status=To%20Do`
- `/api/tasks/?priority=High`

## Database
The project uses MySQL. Django ORM is used for task operations, and raw SQL GROUP BY queries are used for the dashboard summary.

## Notes
- Do not commit the actual `.env` file or database passwords.
- Use `.env.example` as a reference for environment configuration.
- Ensure MySQL is running before starting the Django backend.

## Author
Developed as a Full-Stack Task Management assignment.
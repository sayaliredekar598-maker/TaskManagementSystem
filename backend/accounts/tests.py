from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework.test import APITestCase


class LoginTests(APITestCase):
    url = "/api/accounts/login/"

    def setUp(self):
        cache.clear()  # reset the login throttle between tests
        self.admin = User.objects.create_superuser("boss", "boss@example.com", "S3cret-pass!")
        self.employee = User.objects.create_user("maya", "maya@example.com", "S3cret-pass!")

    def login(self, **data):
        return self.client.post(self.url, data, format="json")

    def test_login_returns_tokens_and_role_without_asking_for_one(self):
        res = self.login(username="maya", password="S3cret-pass!")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["username"], "maya")
        self.assertEqual(res.data["role"], "Employee")
        self.assertTrue(res.data["access"] and res.data["refresh"])

        self.assertEqual(self.login(username="boss", password="S3cret-pass!").data["role"], "Admin")

    def test_wrong_password_unknown_and_inactive_user_share_one_message(self):
        self.employee.is_active = False
        self.employee.save()
        for creds in (
            {"username": "boss", "password": "nope"},
            {"username": "ghost", "password": "S3cret-pass!"},
            {"username": "maya", "password": "S3cret-pass!"},
        ):
            res = self.login(**creds)
            self.assertEqual(res.status_code, 400)
            self.assertEqual(res.data["message"], "Invalid username or password.")
            self.assertNotIn("access", res.data)

    def test_missing_fields_and_role_mismatch(self):
        res = self.login(username="maya")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["message"], "Password is required.")

        res = self.login(username="maya", password="S3cret-pass!", role="Admin")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["message"], "You are not authorized to access this login.")

    def test_login_is_throttled(self):
        codes = [self.login(username="boss", password="nope").status_code for _ in range(11)]
        self.assertEqual(codes[:10], [400] * 10)
        self.assertEqual(codes[10], 429)

    def test_stale_token_does_not_block_login(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer not-a-real-token")
        self.assertEqual(self.login(username="maya", password="S3cret-pass!").status_code, 200)


class TokenTests(APITestCase):

    def setUp(self):
        cache.clear()
        User.objects.create_user("maya", "maya@example.com", "S3cret-pass!")
        res = self.client.post(
            "/api/accounts/login/", {"username": "maya", "password": "S3cret-pass!"}, format="json"
        )
        self.access, self.refresh = res.data["access"], res.data["refresh"]

    def test_api_requires_a_valid_token(self):
        for url in ("/api/tasks/", "/api/tasks/summary/", "/api/tasks/activity/",
                    "/api/contacts/", "/api/contacts/leads/", "/api/accounts/me/"):
            self.assertEqual(self.client.get(url).status_code, 401, url)

        self.client.credentials(HTTP_AUTHORIZATION="Bearer garbage")
        self.assertEqual(self.client.get("/api/tasks/").status_code, 401)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.access}")
        self.assertEqual(self.client.get("/api/tasks/").status_code, 200)
        me = self.client.get("/api/accounts/me/")
        self.assertEqual((me.data["username"], me.data["role"]), ("maya", "Employee"))

    def test_refresh_issues_a_working_access_token(self):
        res = self.client.post("/api/accounts/token/refresh/", {"refresh": self.refresh}, format="json")
        self.assertEqual(res.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        self.assertEqual(self.client.get("/api/tasks/").status_code, 200)

        res = self.client.post("/api/accounts/token/refresh/", {"refresh": "garbage"}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_refresh_token_of_a_deleted_user_is_refused(self):
        User.objects.filter(username="maya").delete()
        res = self.client.post("/api/accounts/token/refresh/", {"refresh": self.refresh}, format="json")
        self.assertEqual(res.status_code, 401)


class UserManagementTests(APITestCase):
    url = "/api/accounts/users/"
    body = {"username": "dan", "email": "dan@example.com", "password": "S3cret-pass!",
            "first_name": "Daniel", "last_name": "Cho"}

    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_superuser("boss", "boss@example.com", "S3cret-pass!")
        self.employee = User.objects.create_user("maya", "maya@example.com", "S3cret-pass!")
        self.client.force_authenticate(self.admin)

    def create(self, **over):
        return self.client.post(self.url, {**self.body, **over}, format="json")

    def test_employees_and_anonymous_users_are_refused(self):
        self.client.force_authenticate(self.employee)
        for res in (self.client.get(self.url), self.create(),
                    self.client.post("/api/accounts/employees/create/", self.body, format="json")):
            self.assertEqual(res.status_code, 403)
            self.assertEqual(res.data["message"], "Only Admin can manage users.")

        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.assertEqual(self.create().status_code, 401)
        self.assertFalse(User.objects.filter(username="dan").exists())

    def test_admin_lists_users_newest_first_without_passwords(self):
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual([u["username"] for u in res.data], ["maya", "boss"])
        self.assertEqual([u["role"] for u in res.data], ["Employee", "Admin"])
        self.assertNotIn("password", res.data[0])
        self.assertTrue(res.data[0]["is_active"])

    def test_admin_creates_an_employee_who_can_sign_in(self):
        res = self.create()
        self.assertEqual(res.status_code, 201)
        self.assertEqual((res.data["username"], res.data["name"], res.data["role"]),
                         ("dan", "Daniel Cho", "Employee"))
        self.assertNotIn("password", res.data)

        user = User.objects.get(username="dan")
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertNotEqual(user.password, self.body["password"])  # stored hashed

        self.client.force_authenticate(None)
        login = self.client.post("/api/accounts/login/",
                                 {"username": "dan", "password": "S3cret-pass!"}, format="json")
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.data["role"], "Employee")

    def test_a_requested_role_or_staff_flag_is_ignored(self):
        res = self.create(role="Admin", is_superuser=True, is_staff=True)
        self.assertEqual(res.data["role"], "Employee")
        self.assertFalse(User.objects.get(username="dan").is_superuser)

    def test_validation_names_the_field(self):
        cases = [
            ({"username": ""}, "username", "Username is required."),
            ({"username": "MAYA"}, "username", "Username already exists."),
            ({"username": "has space"}, "username", "Username may contain only"),
            ({"email": "nope"}, "email", "Enter a valid email address."),
            ({"email": "Maya@Example.com"}, "email", "An account with this email already exists."),
            ({"password": "short1"}, "password", "too short"),
            ({"password": "12345678901"}, "password", "entirely numeric"),
        ]
        for over, field, text in cases:
            res = self.create(**over)
            self.assertEqual(res.status_code, 400, over)
            self.assertIn(text, " ".join(res.data["errors"][field]), over)
        self.assertEqual(User.objects.count(), 2)

    def test_old_create_address_still_works(self):
        res = self.client.post("/api/accounts/employees/create/", self.body, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(self.client.get("/api/accounts/employees/create/").status_code, 405)

    # ---- edit / deactivate ---------------------------------------------------
    def patch(self, user, **data):
        return self.client.patch(f"{self.url}{user.id}/", data, format="json")

    def test_admin_edits_name_and_email_but_not_username_or_role(self):
        res = self.patch(self.employee, first_name="Maya", last_name="Patel", email="maya.p@example.com",
                         username="hacked", role="Admin", is_superuser=True)
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.data["name"], res.data["email"]), ("Maya Patel", "maya.p@example.com"))
        self.assertEqual((res.data["username"], res.data["role"]), ("maya", "Employee"))
        self.employee.refresh_from_db()
        self.assertFalse(self.employee.is_superuser)

    def test_edit_validation(self):
        res = self.patch(self.employee, email="BOSS@example.com")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["errors"]["email"], ["An account with this email already exists."])
        self.assertEqual(self.patch(self.employee, email="").status_code, 400)
        self.assertEqual(self.patch(self.employee, email="nope").status_code, 400)
        # keeping your own email is not a duplicate
        self.assertEqual(self.patch(self.employee, email="maya@example.com").status_code, 200)
        self.assertEqual(self.client.patch(f"{self.url}99999/", {}, format="json").status_code, 404)

    def test_deactivated_user_is_locked_out_at_once_and_can_be_reactivated(self):
        creds = {"username": "maya", "password": "S3cret-pass!"}
        self.client.force_authenticate(None)
        tokens = self.client.post("/api/accounts/login/", creds, format="json").data

        self.client.force_authenticate(self.admin)
        res = self.patch(self.employee, is_active=False)
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.data["is_active"])

        self.client.force_authenticate(None)
        self.assertEqual(self.client.post("/api/accounts/login/", creds, format="json").status_code, 400)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.get("/api/tasks/").status_code, 401)  # existing token is dead too
        self.client.credentials()
        refresh = self.client.post("/api/accounts/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(refresh.status_code, 401)

        self.client.force_authenticate(self.admin)
        self.assertTrue(self.patch(self.employee, is_active=True).data["is_active"])
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post("/api/accounts/login/", creds, format="json").status_code, 200)

    def test_admin_cannot_deactivate_themselves(self):
        res = self.patch(self.admin, is_active=False)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["message"], "You cannot deactivate your own account.")
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_employees_cannot_edit_or_deactivate_anyone(self):
        self.client.force_authenticate(self.employee)
        self.assertEqual(self.patch(self.admin, is_active=False).status_code, 403)
        self.assertEqual(self.patch(self.employee, first_name="X").status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.patch(self.employee, first_name="X").status_code, 401)

    # ---- reset password --------------------------------------------------------
    def reset(self, user, password="N3w-secret-pass"):
        return self.client.post(f"{self.url}{user.id}/reset-password/", {"password": password}, format="json")

    def sign_in(self, username, password):
        self.client.force_authenticate(None)
        self.client.credentials()
        return self.client.post("/api/accounts/login/", {"username": username, "password": password}, format="json")

    def test_admin_resets_a_password_and_old_sessions_end(self):
        old = self.sign_in("maya", "S3cret-pass!").data

        self.client.force_authenticate(self.admin)
        res = self.reset(self.employee)
        self.assertEqual(res.status_code, 200)
        self.assertNotIn("password", res.data)

        # old password no longer works, new one does
        self.assertEqual(self.sign_in("maya", "S3cret-pass!").status_code, 400)
        self.assertEqual(self.sign_in("maya", "N3w-secret-pass").status_code, 200)

        # tokens issued before the reset are dead, including ones minted from the old refresh token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old['access']}")
        self.assertEqual(self.client.get("/api/tasks/").status_code, 401)
        self.client.credentials()
        refreshed = self.client.post("/api/accounts/token/refresh/", {"refresh": old["refresh"]}, format="json")
        self.assertEqual(refreshed.status_code, 401)
        self.assertNotIn("access", refreshed.data)

    def test_reset_leaves_other_users_sessions_alone(self):
        token = self.sign_in("boss", "S3cret-pass!").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.reset(self.employee).status_code, 200)
        self.assertEqual(self.client.get(self.url).status_code, 200)  # the admin is still signed in

    def test_reset_password_validation(self):
        for password, text in (("", "Password is required."), ("short1", "too short"),
                               ("12345678901", "entirely numeric"), ("maya@example.com", "too similar")):
            res = self.reset(self.employee, password)
            self.assertEqual(res.status_code, 400, password)
            self.assertIn(text, " ".join(res.data["errors"]["password"]), password)
        self.assertEqual(self.sign_in("maya", "S3cret-pass!").status_code, 200)  # unchanged

    def test_only_admins_can_reset_passwords(self):
        self.client.force_authenticate(self.employee)
        self.assertEqual(self.reset(self.admin).status_code, 403)
        self.assertEqual(self.reset(self.employee).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.reset(self.employee).status_code, 401)
        self.assertEqual(self.sign_in("boss", "S3cret-pass!").status_code, 200)

        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post(f"{self.url}99999/reset-password/", {"password": "N3w-secret-pass"},
                                          format="json").status_code, 404)

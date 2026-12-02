from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from .models import Task


class TaskApiTests(APITestCase):
    url = "/api/tasks/"

    def setUp(self):
        self.client.force_authenticate(User.objects.create_user("tester"))

    def test_anonymous_requests_are_rejected(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.assertEqual(self.client.post(self.url, {"title": "A"}, format="json").status_code, 401)

    def test_create_and_validation_message(self):
        res = self.client.post(self.url, {"title": "  A  "}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["title"], "A")

        res = self.client.post(self.url, {"title": ""}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["message"], "Title is required and cannot be empty.")

    def test_filter_soft_delete_and_summary(self):
        Task.objects.create(title="a", status="Done", priority="High")
        t = Task.objects.create(title="b")
        res = self.client.get(self.url, {"status": "Done"})
        self.assertEqual(len(res.data), 1)

        # Only finished tasks can be deleted, and deleting is a soft delete.
        self.assertEqual(self.client.delete(f"{self.url}{t.id}/").status_code, 400)
        t.status = "Done"
        t.save()
        self.assertEqual(self.client.delete(f"{self.url}{t.id}/").status_code, 200)
        t.refresh_from_db()
        self.assertTrue(t.is_deleted)
        self.assertEqual(self.client.get(f"{self.url}{t.id}/").status_code, 404)

        res = self.client.get(f"{self.url}summary/")
        self.assertEqual(res.data["by_status"], [{"status": "Done", "count": 1}])

    def test_invalid_filter_and_update(self):
        res = self.client.get(self.url, {"status": "Bogus"})
        self.assertEqual(res.status_code, 400)

        t = Task.objects.create(title="x")
        res = self.client.patch(f"{self.url}{t.id}/", {"status": "Done"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["status"], "Done")

        res = self.client.put(f"{self.url}{t.id}/", {"title": "y", "priority": "Nope"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_search_ordering_due_date_and_overdue(self):
        from datetime import timedelta
        from django.utils import timezone

        today = timezone.localdate()
        Task.objects.create(title="Alpha", assigned_to="Maya", due_date=today - timedelta(days=2))
        Task.objects.create(title="Beta", description="needs review", due_date=today + timedelta(days=1))
        Task.objects.create(title="Gamma", status="Done", due_date=today - timedelta(days=5))
        Task.objects.create(title="Delta")

        titles = lambda r: [t["title"] for t in r.data]
        self.assertEqual(titles(self.client.get(self.url, {"search": "maya"})), ["Alpha"])
        self.assertEqual(titles(self.client.get(self.url, {"search": "REVIEW"})), ["Beta"])
        self.assertEqual(
            titles(self.client.get(self.url, {"ordering": "due_date"})),
            ["Gamma", "Alpha", "Beta", "Delta"],
        )
        self.assertEqual(titles(self.client.get(self.url, {"ordering": "-due_date"}))[-1], "Delta")
        self.assertEqual(self.client.get(self.url, {"ordering": "priority"}).status_code, 400)

        # Overdue excludes Done tasks and tasks without a due date.
        summary = self.client.get(f"{self.url}summary/").data
        self.assertEqual(summary["overdue"], 1)
        self.assertEqual(summary["total"], 4)

        res = self.client.post(self.url, {"title": "D", "due_date": "not-a-date"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post(self.url, {"title": "D", "due_date": "2030-01-31"}, format="json")
        self.assertEqual(res.data["due_date"], "2030-01-31")

    def test_title_max_length_enforced(self):
        res = self.client.post(self.url, {"title": "x" * 201}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["message"], "Title cannot be longer than 200 characters.")
        self.assertEqual(self.client.post(self.url, {"title": "x" * 200}, format="json").status_code, 201)


class ActivityFeedTests(APITestCase):
    url = "/api/tasks/"
    feed = "/api/tasks/activity/"

    def hdr(self, name="Maya", client="c1"):
        """Sign in as `name` (created on first use) from the browser tab `client`."""
        user, _ = User.objects.get_or_create(username=name)
        self.client.force_authenticate(user)
        return {"HTTP_X_CLIENT_ID": client}

    def test_create_update_delete_are_logged_with_actor_and_diff(self):
        res = self.client.post(self.url, {"title": "Ship it"}, format="json", **self.hdr("Maya"))
        tid = res.data["id"]
        self.client.patch(f"{self.url}{tid}/", {"status": "Done", "priority": "High"},
                          format="json", **self.hdr("Daniel", "c2"))
        self.client.delete(f"{self.url}{tid}/", **self.hdr("Priya", "c3"))

        data = self.client.get(self.feed, {"limit": 10}).data
        self.assertEqual([a["action"] for a in data["results"]], ["deleted", "updated", "created"])  # newest first
        self.assertEqual([a["actor"] for a in data["results"]], ["Priya", "Daniel", "Maya"])
        updated = data["results"][1]
        self.assertEqual(updated["details"], "Status: To Do → Done; Priority: Medium → High")
        self.assertEqual(updated["client_id"], "c2")
        self.assertEqual(updated["task_title"], "Ship it")
        self.assertEqual(data["latest"], data["results"][0]["id"])

    def test_after_cursor_returns_only_newer_oldest_first(self):
        self.client.post(self.url, {"title": "A"}, format="json", **self.hdr())
        cursor = self.client.get(self.feed).data["latest"]
        self.assertEqual(self.client.get(self.feed, {"after": cursor}).data["results"], [])

        self.client.post(self.url, {"title": "B"}, format="json", **self.hdr())
        self.client.post(self.url, {"title": "C"}, format="json", **self.hdr())
        res = self.client.get(self.feed, {"after": cursor}).data
        self.assertEqual([a["task_title"] for a in res["results"]], ["B", "C"])
        self.assertEqual(self.client.get(self.feed, {"after": "abc"}).status_code, 400)

    def test_noop_update_not_logged_and_unicode_actor(self):
        res = self.client.post(self.url, {"title": "A", "priority": "Low"}, format="json",
                               **self.hdr("अभिषेक"))
        tid = res.data["id"]
        before = len(self.client.get(self.feed).data["results"])
        self.client.patch(f"{self.url}{tid}/", {"priority": "Low"}, format="json", **self.hdr())
        self.assertEqual(len(self.client.get(self.feed).data["results"]), before)
        self.assertEqual(self.client.get(self.feed).data["results"][0]["actor"], "अभिषेक")

    def test_actor_is_the_signed_in_user_not_a_client_supplied_name(self):
        user = User.objects.create_user("maya.p", first_name="Maya", last_name="Patel")
        self.client.force_authenticate(user)
        self.client.post(self.url, {"title": "A"}, format="json", HTTP_X_ACTOR="Someone Else")
        self.assertEqual(self.client.get(self.feed).data["results"][0]["actor"], "Maya Patel")

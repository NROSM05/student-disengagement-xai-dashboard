import os
import unittest
from unittest.mock import patch

import httpx
import numpy as np
from fastapi import FastAPI
from fastapi.testclient import TestClient

import advisor
from explanations import drivers


class PortfolioTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(advisor.router)
        self.client = TestClient(app)
        advisor.events.clear()
        self.data = dict(total_clicks=281, avg_score=0, prediction="Fail", probability=0)
        for mock in (patch.dict(os.environ, ENABLE_GEMINI="0", GEMINI_API_KEY="test"),
                     patch.object(advisor, "verify_token", return_value="user1")):
            mock.start()
            self.addCleanup(mock.stop)

    def post(self, **params):
        return self.client.post("/generate-advice", json={**self.data, **params},
                                headers={"Authorization": "Bearer fake"})

    def test_auth(self):
        self.assertEqual(self.client.post("/generate-advice", json=self.data).status_code, 401)
        with patch.object(advisor, "verify_token", side_effect=ValueError):
            self.assertEqual(self.post().status_code, 401)

    def test_invalid(self):
        response = self.post(total_clicks=-100, avg_score=150, probability=1.5)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(len(response.json()["detail"]), 3)

    def test_fallback(self):
        self.assertIn("0.0%", self.post().json()["advice"])
        self.assertIn("95.0%", self.post(prediction="Pass", probability=.95).json()["advice"])
        self.assertIn("Subject:", self.post(mode="email").json()["advice"])

    def test_email_context(self):
        drafts = [self.post(mode="email", **values).json() for values in (
            {"total_clicks": 0}, {}, {"avg_score": 35},
            {"avg_score": 80, "prediction": "Pass", "probability": .91})]
        self.assertEqual(len({d["advice"] for d in drafts}), 4)
        for draft in drafts:
            self.assertEqual(draft["fallback_reason"], "disabled")
            self.assertNotIn("%", draft["advice"])

    def test_missing_key(self):
        with patch.dict(os.environ, ENABLE_GEMINI="1", GEMINI_API_KEY=""):
            self.assertEqual(self.post().json()["fallback_reason"], "missing_key")

    def test_provider_status(self):
        os.environ["ENABLE_GEMINI"] = "1"
        error = httpx.HTTPStatusError("private", request=httpx.Request("POST", "https://example.org"),
                                      response=httpx.Response(403))
        with patch.object(advisor, "generate", side_effect=error):
            result = self.post().json()
            self.assertEqual(result["fallback_reason"], "provider_http_403")
            self.assertNotIn("private", str(result))

    def test_provider_error(self):
        os.environ["ENABLE_GEMINI"] = "1"
        with patch.object(advisor, "generate", side_effect=httpx.ReadTimeout("timeout")):
            self.assertEqual(self.post().json()["fallback_reason"], "timeout")

    def test_provider_response(self):
        os.environ["ENABLE_GEMINI"] = "1"
        with patch.object(advisor, "generate", return_value="Example") as generate:
            result = self.post().json()
            self.assertEqual(result["source"], "gemini")
            self.assertIn("Recommendation:\nExample", result["advice"])
            generate.assert_awaited_once()

    def test_reject_unsafe_drafts(self):
        os.environ["ENABLE_GEMINI"] = "1"
        for body in ("Hi team", "Clicks: 281", "Assessment average: 0%", "Lack of proficiency"):
            with patch.object(advisor, "generate", return_value=body):
                self.assertEqual(self.post(mode="email").json()["source"], "fallback")

    def test_student_email_and_uncertain_record(self):
        os.environ["ENABLE_GEMINI"] = "1"
        with patch.object(advisor, "generate", return_value="What would help you prepare?"):
            email = self.post(mode="email").json()
            self.assertEqual(email["source"], "gemini")
            self.assertIn("Hello,", email["advice"])
            self.assertTrue(email["advice"].endswith("Your tutor"))
            self.assertNotIn("281", email["advice"])
            self.assertIn("missing or unmarked", self.post().json()["advice"])

    def test_limit(self):
        for _ in range(6):
            self.assertEqual(self.post().status_code, 200)
        self.assertEqual(self.post().status_code, 429)
        with patch.object(advisor, "verify_token", return_value="user2"):
            self.assertEqual(self.post().status_code, 200)

    def test_class_axis(self):
        columns = ["region_A", "region_B", "avg_score"]
        passing = np.array([[1, -3, 4]])
        for values in ([-passing, passing], np.stack([-passing, passing], axis=-1), passing):
            self.assertEqual(drivers(values, columns, 1), {"region": -2, "avg_score": 4})
        with self.assertRaises(ValueError):
            drivers(passing, columns[:2], 1)

    def test_early_contract(self):
        url = "/early-advice"
        payload = dict(day=60, topic="planning", mode="email")
        headers = {"Authorization": "Bearer fake"}
        self.assertEqual(self.client.post(url, json=payload).status_code, 401)
        for extra in [dict(day=45), dict(student_id=1), dict(topic="custom prompt")]:
            self.assertEqual(self.client.post(url, headers=headers, json={**payload, **extra}).status_code, 422)
        result = self.client.post(url, headers=headers, json=payload).json()
        self.assertEqual(result["source"], "fallback")
        self.assertEqual(result["advice"].count("short chat"), 1)
        self.assertIn("deadline", result["advice"])

    def test_early_provider(self):
        headers = {"Authorization": "Bearer fake"}
        payload = dict(day=90, topic="routine", mode="advice")
        with patch.dict(os.environ, ENABLE_GEMINI="1"), patch.object(advisor, "generate") as gen:
            gen.return_value = "Ask about offline reading."
            response = self.client.post("/early-advice", headers=headers, json=payload).json()
            self.assertEqual(response["source"], "gemini")
            self.assertIn("mid-module", advisor.focus(gen.call_args.args[0])[0])
            gen.return_value = "You will fail."
            response = self.client.post("/early-advice", headers=headers, json=payload).json()
            self.assertEqual(response["source"], "fallback")
            self.assertIn("offline work", response["advice"])

    def test_tutor_voice_and_email(self):
        req = advisor.EarlyRequest(day=90, topic="routine", mode="advice")
        with self.assertRaises(ValueError):
            advisor.compose(req, "Plan your study time.")
        self.assertIn("Ask the student", advisor.compose(req, "Ask the student about their routine."))
        req.mode = "email"
        with self.assertRaises(ValueError):
            advisor.compose(req, "Let's check in at the mid-module review.")
        self.assertIn("Hello,\n\nHow", advisor.compose(req, "How is the module going?"))

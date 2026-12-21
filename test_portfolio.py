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

    def test_provider_error(self):
        os.environ["ENABLE_GEMINI"] = "1"
        with patch.object(advisor, "generate", side_effect=httpx.ReadTimeout("timeout")):
            self.assertEqual(self.post().json()["source"], "fallback")

    def test_provider_response(self):
        os.environ["ENABLE_GEMINI"] = "1"
        with patch.object(advisor, "generate", return_value="Example") as generate:
            self.assertEqual(self.post().json(), {"source": "gemini", "advice": "Example"})
            generate.assert_awaited_once()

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

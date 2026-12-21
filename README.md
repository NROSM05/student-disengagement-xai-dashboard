# Student Risk Dashboard | Explainable AI

A tutor can select a record, examine a model’s estimate of passing and see which inputs influenced the estimate. The dashboard offers a suggested check-in or an email draft for human review. It never sends email.

**Kingston University London · Final-year project · 73%**
[Try the interactive demo](https://student-disengagement-xai-dashboard.vercel.app/) · [Open University Learning Analytics Dataset](https://analyse.kmi.open.ac.uk/open_dataset)

Choose **Explore a sample case** without signing in. The recorded example shows how 281 clicks and a recorded assessment average of 0% contribute to a 2% estimated chance of passing. A tutor’s first step is to check whether assessment data is missing.

![Analysis of record 30268 showing a 2% pass estimate, SHAP contributions and a suggested check-in](docs/screenshots/analysis.png)

*Performance and activity made the largest downward contributions to this estimate. The suggested check-in asks the tutor to investigate missing scores.*

## Staff workflow

The React and Vite portal lets an existing account holder select an OULAD record, run a random forest through FastAPI, inspect SHAP contributions and review a proposed intervention. Tutors can save a case in Firestore, download a PDF or draft an email. The hosted advisor uses rule-based templates.

<details>
<summary>View the classroom and a saved intervention</summary>

### Finding a record

The classroom lists activity and grades together. The third row is the record used in the public demo.

![Classroom table with record 30268 showing 281 clicks and a recorded grade of 0%](docs/screenshots/classroom.png)

### Reviewing a saved case

The case log keeps the dated recommendation alongside the student ID and offers a PDF download.

![Saved intervention for record 30268 with a rule-based briefing and download button](docs/screenshots/intervention.png)

</details>

## Design and evaluation

I surveyed 12 students and 4 academic staff. Of the 12 students, 11 expressed scepticism about unexplained risk flags or said they would ignore them. I paired feature contributions with written suggestions so a tutor can investigate a flag before taking action.

The original report recorded 74.2% accuracy for a 100-tree random forest on a random 80/20 split. This historical result does not establish early-warning performance. Activity and assessment features aggregate by student across records. The same student may appear in both splits, and later activity may be included. Future evaluation should separate students and use a fixed prediction date, a baseline, recall, precision and calibration checks.

## How to read a result

- A fail prediction with a displayed 0% pass probability is a rounded estimate. The model cannot establish certainty.
- SHAP contributions refer to the pass class. One-hot columns are summed by field. Green raises the estimate relative to its baseline and red lowers it. These associations do not establish causes.
- Missing scores may appear as zero. The model includes demographic inputs, so bias needs evaluation. Use for demonstration only. Never make academic decisions from these scores.

## Run locally

Use trusted model artifacts only. From the repository root, check for studentInfo.csv, studentAssessment.csv, studentVle.csv, student_model.pkl, model_columns.pkl and shap_explainer.pkl. Use Python 3.13 and the pinned ML packages in requirements.txt to load the saved model. Do not regenerate the artifacts just to run tests.

    python -m pip install -r requirements.txt
    python -m unittest -v test_portfolio
    python -m uvicorn main:app --reload

In another terminal, set VITE_FIREBASE_API_KEY in fyp-frontend/.env for the existing Firebase web app. Use a Firebase test account. For a different Firebase project, update the web configuration and backend FIREBASE_PROJECT_ID together.

    cd fyp-frontend
    npm ci
    npm test
    npm run build
    npm run dev

Open http://localhost:3000. Explore the static example or sign in, select a student, run the model, get advice and draft an email. Check the source label before logging anything. The API defaults to http://127.0.0.1:8000 in development. Set VITE_API_URL to a trusted API origin before building for deployment. Only send Firebase tokens to your own backend.

## API and deployment

React sends a Firebase ID token with each API request. FastAPI verifies it before GET /students, POST /predict and POST /generate-advice. Requests without a token should return 401. The advisor accepts total_clicks, avg_score, prediction, probability and mode (advice or email). Its response contains advice and source (fallback or gemini).

The advisor allows six requests per user and 60 overall per minute per server process. The portal has no public registration form. Firebase sign-in alone does not verify faculty status. Before enabling paid usage enforce shared quotas across workers, check Firebase access rules, restrict enrolment and review provider usage. Student IDs and region are omitted from the draft request. Firebase case logs are separate.

Gemini is optional and disabled by default. To enable it, set `GEMINI_API_KEY` and `ENABLE_GEMINI=1` on the backend only. `GEMINI_MODEL` overrides the default model. Keep provider secrets out of browser builds. If generation fails, the advisor returns a labelled rule-based draft.

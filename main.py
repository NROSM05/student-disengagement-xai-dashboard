from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import joblib
import pandas as pd
from advisor import router, require_user
from explanations import drivers
from fastapi import Depends

app = FastAPI()
app.include_router(router)

@app.get("/")
def home():
    return {"status": "Intelligence Server is Online", "university": "Kingston"}

origins = [
    "https://student-disengagement-xai-dashboard-a5fkmaz8o-nrosm05s-projects.vercel.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://student-disengagement-xai-dashboard.vercel.app", 
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load AI artifacts
model = joblib.load('student_model.pkl')
model_columns = joblib.load('model_columns.pkl')
explainer = joblib.load('shap_explainer.pkl')

# --- ENHANCED DATASET LOADING ---
# We now load and merge the data so the "Classroom" has real clicks and scores
try:
    info = pd.read_csv('studentInfo.csv')
    vle = pd.read_csv('studentVle.csv')
    assess = pd.read_csv('studentAssessment.csv')

    # Calculate total clicks
    clicks = vle.groupby('id_student')['sum_click'].sum().reset_index()
    clicks.columns = ['id_student', 'total_clicks']

    # Calculate average scores
    assess['score'] = pd.to_numeric(assess['score'], errors='coerce')
    scores = assess.groupby('id_student')['score'].mean().reset_index()
    scores.columns = ['id_student', 'avg_score']

    # Merge demographics with activity data
    student_df = pd.merge(info, clicks, on='id_student', how='left')
    student_df = pd.merge(student_df, scores, on='id_student', how='left')
    student_df = student_df.fillna({'total_clicks': 0, 'avg_score': 0})
    
except Exception as e:
    print(f"Data loading error: {e}")
    student_df = pd.DataFrame()

class StudentData(BaseModel):
    gender: str
    region: str
    highest_education: str = "A Level" 
    age_band: str
    total_clicks: int = Field(ge=0)
    avg_score: float = Field(ge=0, le=100)

@app.get("/students", dependencies=[Depends(require_user)])
def get_students():
    """Returns students with their REAL clicks and scores."""
    if student_df.empty: return []
    fields = ["id_student", *StudentData.model_fields]
    return student_df[fields].drop_duplicates("id_student").head(50).to_dict(orient="records")

@app.post("/predict", dependencies=[Depends(require_user)])
def predict_student(data: StudentData):
    row = pd.DataFrame([data.model_dump()])
    encoded = pd.get_dummies(row, dtype=int).reindex(columns=model_columns, fill_value=0)
    pass_index = list(model.classes_).index(1)
    probability = float(model.predict_proba(encoded)[0, pass_index])
    return {
        "success_prediction": "Pass" if model.predict(encoded)[0] == 1 else "Fail",
        "probability": probability,
        "feature_importance": drivers(explainer.shap_values(encoded), model_columns, pass_index),
    }

if __name__ == "__main__":
    import uvicorn
    import os
    # Use the PORT environment variable provided by Render, defaulting to 10000
    port = int(os.environ.get("PORT", 10000))
    uvicorn.run(app, host="0.0.0.0", port=port)

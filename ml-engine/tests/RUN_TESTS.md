# Test & Pipeline Command Reference (`resume_matching_engine1`)

Run all commands from `c:\Users\HP\Desktop\resume_matching_engine1` using `.\.venv\Scripts\python.exe`.

## 1. Run All Tests
```powershell
.\tests\run_all_tests.ps1
```
Or directly:
```powershell
.\.venv\Scripts\python.exe -m pytest -v tests
```

## 2. Run Individual Stage Tests
- **Basic PDF & Real Resume Entity Checks:**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_00_basic_pdf_and_real_resume_entities.py
  ```
- **Steps 1–4 (Dataset, Noise Cleaning, Schema):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_01_dataset_and_cleaning.py
  ```
- **Steps 5–7 (BIO Tags, BERT Subword Alignment, 80/10/10 Split):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_02_bio_and_tokenizer_alignment.py
  ```
- **Steps 8–14 (Seqeval, Regex, BERT v2, GLiNER, Hybrid NER):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_03_ner_models_and_regex.py
  ```
- **Resume Normalization & CandidateProfile:**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_04_profile_and_normalizer.py
  ```
- **GLiNER 2.5 (`fastino/gliner2.5-base-v1`) JD Parser (Text + PDF):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_05_jd_parser_gliner25.py
  ```
- **Step 17 (Semantic Calibration & 15-D Feature Extraction):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_06_matching_features.py
  ```
- **Steps 18 & 19 (LambdaRank + Regressor, 70/30 Ranking, PDF Report):**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_07_ranking_and_report.py
  ```
- **Local FastAPI Server & Interactive Test UI:**
  ```powershell
  .\.venv\Scripts\python.exe -m pytest -v tests/test_08_api.py
  ```

## 3. CLI & Local Server Commands
```powershell
# Launch local browser UI (http://127.0.0.1:8000) & Swagger docs (http://127.0.0.1:8000/docs)
.\.venv\Scripts\uvicorn.exe src.api:app --host 0.0.0.0 --port 8000 --workers 1
# Extract CandidateProfile from a PDF resume
.\.venv\Scripts\python.exe -m src.cli extract-resume --resume data/raw/resumes/sample_resume4.pdf --backend hybrid

# Extract JobDescriptionProfile from a JD (.txt or .pdf) using GLiNER 2.5
.\.venv\Scripts\python.exe -m src.cli extract-jd --jd data/jds/sample_jd_ml.txt

# Train LambdaRank + LGBMRegressor and save models/ranker/candidate_ranker.pkl
.\.venv\Scripts\python.exe -m src.cli train-ranker --num-jds 120 --candidates-per-jd 20

# Rank all resumes in a folder against a JD (Top N)
.\.venv\Scripts\python.exe -m src.cli rank-resumes --jd data/jds/sample_jd_ml.txt --resumes-dir data/raw/resumes --top-k 10

# Generate the Matching & Ranking Technical Justification PDF Report
.\.venv\Scripts\python.exe -m src.cli generate-report --output reports/matching_ranking_report.pdf
```

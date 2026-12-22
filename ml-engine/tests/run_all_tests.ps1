$ErrorActionPreference = "Stop"
Write-Host "Running complete matching & ranking test suite in resume_matching_engine1..." -ForegroundColor Cyan
.\.venv\Scripts\python.exe -m pytest `
  tests/test_00_basic_pdf_and_real_resume_entities.py `
  tests/test_01_dataset_and_cleaning.py `
  tests/test_02_bio_and_tokenizer_alignment.py `
  tests/test_03_ner_models_and_regex.py `
  tests/test_04_profile_and_normalizer.py `
  tests/test_05_jd_parser_gliner25.py `
  tests/test_06_matching_features.py `
  tests/test_07_ranking_and_report.py `
  tests/test_08_api.py `
  -v
if ($LASTEXITCODE -ne 0) {
  Write-Error "Test suite failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}
Write-Host "`nAll tests passed!" -ForegroundColor Green

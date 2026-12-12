ApplySaathi AI — local demo (Windows)

PROJECT STRUCTURE
- server.py, llm.py, validate.py: Python backend
- public/index.html: ApplySaathi chat interface
- public/portal.html: demo government application portal
- public/assist.js: in-page green ApplySaathi assistant (no extension needed for this demo)
- data/: user profiles and uploaded documents (created automatically)

RUN
1. Extract the folder.
2. Open the ApplySaathi_Updated folder, type cmd in File Explorer address bar, and press Enter.
3. Run: python server.py
4. Open: http://localhost:8000/  (use localhost, not 127.0.0.1)

GEMINI OCR / CHAT (optional)
In the same Windows CMD window, before running python server.py:
  set LLM_PROVIDER=gemini
  set LLM_API_KEY=YOUR_NEW_GOOGLE_AI_STUDIO_KEY
  set LLM_MODEL=YOUR_AVAILABLE_GEMINI_MODEL_ID

Use the exact model ID listed by your Google AI Studio API key, without the leading "models/".
Do not put the API key in source files or share it. If a key was exposed in a screenshot, revoke it and create a new one.

WHAT CHANGED
- Marksheet OCR extracts all supported fields in one Gemini request.
- Valid extracted values are saved automatically in the user's profile.
- The chat shows one consolidated report: saved fields, fields needing review, and still-missing fields.
- Saved fields are skipped by the question flow; only missing fields are asked next.
- Existing valid/manual profile values are not overwritten by later uncertain OCR values.
- A side question (for example, "What is domicile?") is answered without clearing the pending form question.
- Pending question and selected exam/step are stored on the server so the chat can resume after a page refresh.
- The green portal assistant keeps a pause/resume position and resumes from the next unfilled field after Stop.
- Existing microphone, plus menu, camera, photo/signature upload, review and manual-submit demo flow are preserved.

FLOW
Login with any 10-digit mobile -> choose the demo exam -> upload a marksheet or enter details -> upload photo/signature -> eligibility check -> open demo portal -> Fill the form live -> Review -> AI check -> user manually submits the demo form.

NOTES
- This is a local demonstration, not a connection to a real government website.
- The demo portal does not automatically submit a real application, bypass CAPTCHA, or log in to a government account.
- Photo and signature uploads are resized in the browser to the demo portal's size requirements.
- Without a valid AI key/model, manual form entry remains available, but Gemini OCR/chat understanding will not run.
- Data is stored locally under data/ by mobile number. Use dummy/test data during demonstrations.

# ApplySaathi AI — Chrome Extension (Manifest V3)

## Safety Design
- Works strictly on local demo/mock portal origins (`localhost:3000`, `127.0.0.1:3000`, `localhost:8000`).
- Fills only reviewed candidate profile/draft fields (`full_name`, `father_name`, `mother_name`, `dob`, `gender`, `category`, `mobile_number`, `email`, `address`, `district`, `pincode`, `qualification`, `board`, `passing_year`, `percentage`).
- **Never** solves CAPTCHA, **never** intercepts OTP, and **never** clicks Submit.

## Installation (Chrome Developer Mode)
1. Open Chrome and go to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `ApplySaathi_Updated/extension` folder.

## Testing Instructions
1. Start the FastAPI backend (`http://localhost:8000`) and Next.js frontend (`http://localhost:3000`).
2. Sign in to ApplySaathi, complete your profile, and open `/apply/[jobId]`.
3. Click **Save Draft** (this stages the reviewed draft to `window.postMessage`, which `content.js` saves in `chrome.storage.local`).
4. Open `http://localhost:3000/mock-portal`, solve the manual CAPTCHA to enter the form, click the **ApplySaathi Autofill** extension icon, and click **Fill Mock Portal Fields**.
5. Inspect every filled step and manually check the declaration + Submit button.

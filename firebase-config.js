// OPTIONAL. While these are placeholders, Hangaroo runs in classroom mode: the teacher's page hosts the game and no Firebase is needed.
// To use Firebase instead (teacher accounts, results on any computer), paste your own project's values here.
// Firebase console > Project settings > General > Your apps > SDK setup and configuration.
// These values identify the project; they are not secrets. Never put a service-account key in this folder.
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  databaseURL: 'https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com',   // copy exactly: regional databases end differently
  projectId: 'YOUR_PROJECT_ID',
  appId: 'YOUR_APP_ID'
};
// Must match GAME_REGION of the Cloud Functions.
export const functionsRegion = 'us-central1';
// 'auto' uses the local emulators only while the values above are still placeholders and the page is on port 5050.
export const useEmulators = 'auto';

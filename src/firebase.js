import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const cleanEnv = (val, fallback) => (val || fallback || '').trim();

const firebaseConfig = {
  apiKey: cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY, "AIzaSyCJPae4slei6Dpp955mYiMkH7eLDQBXrLo"),
  authDomain: cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, "best-goal-award.firebaseapp.com").replace(/^https?:\/\//, '').replace(/\/+$/, ''),
  projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID, "best-goal-award"),
  storageBucket: cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, "best-goal-award.firebasestorage.app"),
  messagingSenderId: cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID, "626367146562"),
  appId: cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID, "1:626367146562:web:3c6607873a8bac067cdbdb")
};

export const cloudinaryConfig = {
  cloudName: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || "rskjobor",
  uploadPreset: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || "ml_default"
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.apiKey !== "YOUR_API_KEY" &&
  firebaseConfig.projectId &&
  firebaseConfig.projectId !== "YOUR_PROJECT_ID"
);

export const isCloudinaryConfigured = Boolean(
  cloudinaryConfig.cloudName &&
  cloudinaryConfig.cloudName !== "YOUR_CLOUD_NAME" &&
  cloudinaryConfig.uploadPreset &&
  cloudinaryConfig.uploadPreset !== "YOUR_UNSIGNED_PRESET"
);

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  auth.languageCode = 'ar';
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
}

export { app, auth, db, googleProvider };

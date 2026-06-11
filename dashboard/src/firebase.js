// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyACgahq2BHIXt2olWW2GjDe_1v7rXwt1lE",
  authDomain: "drdo-b859c.firebaseapp.com",
  projectId: "drdo-b859c",
  storageBucket: "drdo-b859c.firebasestorage.app",
  messagingSenderId: "248974988842",
  appId: "1:248974988842:web:7373e1efb33ae010375553",
  measurementId: "G-FR9ZCZN2M0"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

export { app, analytics };

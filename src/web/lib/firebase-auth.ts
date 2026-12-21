import { clientEnv, isGoogleAuthConfigured } from "./env";

function mapFirebaseError(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";

  switch (code) {
    case "auth/popup-closed-by-user":
      return "Jendela masuk Google ditutup sebelum proses selesai.";
    case "auth/cancelled-popup-request":
      return "Permintaan masuk Google dibatalkan karena ada jendela masuk lain yang aktif.";
    case "auth/popup-blocked":
      return "Browser memblokir jendela pop-up Google. Izinkan pop-up untuk situs ini lalu coba lagi.";
    case "auth/unauthorized-domain":
      return "Domain situs ini belum terdaftar pada Authorized Domains di Firebase Console.";
    case "auth/network-request-failed":
      return "Koneksi jaringan gagal saat menghubungi layanan Google. Periksa internet Anda.";
    case "auth/operation-not-allowed":
      return "Metode masuk Google belum diaktifkan pada proyek Firebase sekolah.";
    default:
      return "Gagal masuk menggunakan akun Google. Silakan coba kembali.";
  }
}

async function getFirebaseAuthInstance() {
  if (!isGoogleAuthConfigured) {
    throw new Error(
      "Konfigurasi Google Sign-In browser (VITE_FIREBASE_*) belum lengkap pada lingkungan ini.",
    );
  }

  const [{ initializeApp, getApps, getApp }, { getAuth }] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
  ]);

  const app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey: clientEnv.VITE_FIREBASE_API_KEY,
          authDomain: clientEnv.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: clientEnv.VITE_FIREBASE_PROJECT_ID,
          appId: clientEnv.VITE_FIREBASE_APP_ID,
        });

  return getAuth(app);
}

export async function signInWithGoogleForIdToken(): Promise<{
  idToken: string;
  email: string | null;
}> {
  const auth = await getFirebaseAuthInstance();
  const { GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const credential = await signInWithPopup(auth, provider);
    const idToken = await credential.user.getIdToken(true);
    return {
      idToken,
      email: credential.user.email,
    };
  } catch (error) {
    throw new Error(mapFirebaseError(error));
  }
}

export async function signOutFirebaseClient(): Promise<void> {
  if (!isGoogleAuthConfigured) {
    return;
  }
  try {
    const auth = await getFirebaseAuthInstance();
    const { signOut } = await import("firebase/auth");
    await signOut(auth);
  } catch {
    // Abaikan galat pembersihan sesi klien Firebase
  }
}

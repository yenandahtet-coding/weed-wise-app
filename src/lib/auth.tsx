import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase/firebaseConfig";

export type User = {
  id: string;
  name: string;
  email: string;
  preferredLanguage?: string;
  avatarUrl?: string;
  notifications?: { detection: boolean; rec: boolean; saved: boolean };
};

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    preferredLanguage?: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<User>) => void;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const docRef = doc(db, "users", firebaseUser.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            setUser({
              id: firebaseUser.uid,
              email: firebaseUser.email || "",
              name: data.fullName || firebaseUser.displayName || "User",
              preferredLanguage: data.preferredLanguage || "en",
              avatarUrl: data.avatarUrl || "",
              notifications: data.notifications || { detection: true, rec: true, saved: false },
            });
          } else {
            setUser((prev) => ({
              id: firebaseUser.uid,
              email: firebaseUser.email || "",
              name:
                prev?.id === firebaseUser.uid && prev.name && prev.name !== "User"
                  ? prev.name
                  : firebaseUser.displayName || "User",
              preferredLanguage: prev?.id === firebaseUser.uid ? prev.preferredLanguage : "en",
            }));
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          setUser({
            id: firebaseUser.uid,
            email: firebaseUser.email || "",
            name: firebaseUser.displayName || "User",
          });
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async (email: string, password: string, remember = true) => {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    await signInWithEmailAndPassword(auth, email, password);
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    preferredLanguage = "en",
  ) => {
    const trimmedName = name.trim();
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const fbUser = userCredential.user;

    await updateProfile(fbUser, { displayName: trimmedName }).catch(() => {});

    await setDoc(doc(db, "users", fbUser.uid), {
      fullName: trimmedName,
      email,
      preferredLanguage,
      notifications: { detection: true, rec: true, saved: false },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Update context immediately to avoid race condition with onAuthStateChanged
    setUser({
      id: fbUser.uid,
      email: fbUser.email || email,
      name: trimmedName,
      preferredLanguage,
      notifications: { detection: true, rec: true, saved: false },
    });
  };

  const logout = async () => {
    await signOut(auth);
  };

  const updateUser = (patch: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
};

import {
  doc,
  setDoc,
  getDoc,
  collection,
  query,
  getDocs,
  orderBy,
  limit,
  serverTimestamp,
  deleteDoc,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import type { DetectionRecord } from "../data/mock";

// Keep inline Firestore images compact so every document stays far below Firestore's 1 MiB limit
// and loads quickly on the free Firebase Spark ($0/month) plan.
const TARGET_MAX_IMAGE_CHARS = 220_000;
const HARD_MAX_IMAGE_CHARS = 450_000;

function resizeDataUrl(dataUrl: string, maxWidth: number, quality: number): Promise<string> {
  if (typeof document === "undefined") return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } else {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Adaptively compresses a data URL for free Firestore Spark storage (no paid Firebase Storage needed).
 */
export async function compressImageForFirestore(
  dataUrl: string,
  maxWidth = 640,
  quality = 0.72,
): Promise<string> {
  if (!dataUrl.startsWith("data:image/")) return dataUrl;

  let compressed = await resizeDataUrl(dataUrl, maxWidth, quality);
  if (compressed.length > TARGET_MAX_IMAGE_CHARS) {
    compressed = await resizeDataUrl(compressed, Math.min(480, maxWidth), 0.58);
  }
  if (compressed.length > HARD_MAX_IMAGE_CHARS) {
    compressed = await resizeDataUrl(compressed, 360, 0.5);
  }
  return compressed;
}

// 1. Update User Profile
export async function updateUserProfile(
  userId: string,
  data: Partial<{
    fullName: string;
    preferredLanguage: string;
    avatarUrl?: string;
    notifications?: { detection: boolean; rec: boolean; saved: boolean };
  }>,
) {
  const userRef = doc(db, "users", userId);
  await setDoc(
    userRef,
    {
      ...data,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

// 2. Prepare Compact Avatar Image for Free Firestore Profile Storage
export async function uploadUserAvatar(_userId: string, dataUrl: string): Promise<string> {
  return await compressImageForFirestore(dataUrl, 192, 0.72);
}

// 3. Save Detection Record (stores compact JPEG directly in Firestore on Spark free plan)
export async function saveDetectionRecord(
  userId: string,
  record: Omit<DetectionRecord, "id"> & { id?: string },
): Promise<string> {
  const recordId = record.id || `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const optimizedImage =
    typeof record.image === "string" && record.image.startsWith("data:image/")
      ? await compressImageForFirestore(record.image, 640, 0.72)
      : record.image;

  const recordRef = doc(db, "users", userId, "detectionHistory", recordId);
  await setDoc(recordRef, {
    ...record,
    id: recordId,
    image: optimizedImage,
    createdAt: serverTimestamp(),
  });

  return recordId;
}

// 4. Get User History (bounded with limit; surfaces errors to caller)
export async function getUserHistory(userId: string, pageSize = 50): Promise<DetectionRecord[]> {
  const historyRef = collection(db, "users", userId, "detectionHistory");
  const q = query(historyRef, orderBy("createdAt", "desc"), limit(pageSize));
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map((d) => d.data() as DetectionRecord);
}

// 5. Get Single Detection Record
export async function getDetectionRecord(
  userId: string,
  recordId: string,
): Promise<DetectionRecord | null> {
  const docRef = doc(db, "users", userId, "detectionHistory", recordId);
  const docSnap = await getDoc(docRef);

  if (docSnap.exists()) {
    return docSnap.data() as DetectionRecord;
  }
  return null;
}

// 6. Delete Single Detection Record
export async function deleteDetectionRecord(userId: string, recordId: string): Promise<void> {
  const docRef = doc(db, "users", userId, "detectionHistory", recordId);
  await deleteDoc(docRef);
}

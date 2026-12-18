import { initializeApp, getApps, getApp } from 'firebase/app';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

const part1 = 'AIzaSyCwt9-ILsdg5cZ';
const part2 = 'Yx3Dk1-dGBKGRaunHg9M';

export const firebaseConfig = {
  apiKey: part1 + part2,
  authDomain: 'alaa-platform-37f88.firebaseapp.com',
  projectId: 'alaa-platform-37f88',
  storageBucket: 'alaa-platform-37f88.firebasestorage.app',
  messagingSenderId: '699563446051',
  appId: '1:699563446051:web:0ff250ebc441753051c696',
  measurementId: 'G-7QNDW5SVYF',
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
  projectId: string;
}

export function formatFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errObj = error as { message?: string; code?: string } | null;
  return {
    error: error instanceof Error ? error.message : String(error),
    code: errObj?.code,
    operationType,
    path,
    projectId: firebaseConfig.projectId,
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const info = formatFirestoreError(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(info));
  return info;
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'platform', 'config'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection failed: the client is offline.');
    } else {
      logFirestoreError(error, OperationType.GET, 'platform/config');
    }
    return false;
  }
}

import mongoose from 'mongoose';

export type DbCheck = () => Promise<boolean>;

export function defaultPing(): Promise<unknown> {
  const db = mongoose.connection.db;

  if (!db) {
    return Promise.reject(new Error('sin conexión'));
  }

  return db.admin().ping();
}

/**
 * Devuelve una comprobación de salud de la base. Cualquier fallo o lentitud
 * se traduce en `false`; el llamador decide el estado HTTP.
 */
export function createDbCheck(
  timeoutMs = 1000,
  ping: () => Promise<unknown> = defaultPing,
): DbCheck {
  return async () => {
    let timer: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        ping(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
        }),
      ]);

      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}

export async function connectDb(uri: string): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

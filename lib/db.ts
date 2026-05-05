import mysql from "mysql2/promise";

// Connection pool — di Next.js dev mode modul bisa di-reload, jadi kita
// cache pool di globalThis supaya tidak bocor connection setiap HMR.
declare global {
  // eslint-disable-next-line no-var
  var __retailBoardPool: mysql.Pool | undefined;
}

export function getPool(): mysql.Pool {
  if (!globalThis.__retailBoardPool) {
    globalThis.__retailBoardPool = mysql.createPool({
      host: process.env.DB_HOST ?? "localhost",
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER ?? "root",
      password: process.env.DB_PASSWORD ?? "",
      database: process.env.DB_NAME ?? "retail_board",
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true, // DATE/DATETIME → string, hindari timezone drift
      namedPlaceholders: false,
    });
  }
  return globalThis.__retailBoardPool;
}

// Helper transaksi — pastikan rollback kalau ada error.
export async function withTx<T>(
  fn: (conn: mysql.PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const poolConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "kalarava_db",
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  timezone: "Z",
  allowPublicKeyRetrieval: true,
  ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {}),
};

export const pool = mysql.createPool(poolConfig);

let dbConnected = false;
export const isDbConnected = () => dbConnected;

export const connectDB = async () => {
  const adminConn = await mysql.createConnection({
    host: poolConfig.host,
    port: poolConfig.port,
    user: poolConfig.user,
    password: poolConfig.password,
    allowPublicKeyRetrieval: true,
    ...(poolConfig.ssl ? { ssl: poolConfig.ssl } : {}),
  });
  try {
    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${poolConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await adminConn.end();
  }

  const conn = await pool.getConnection();
  try {
    await conn.ping();
    dbConnected = true;
    console.log(
      `MySQL connected: ${poolConfig.database} (${poolConfig.host}:${poolConfig.port})`
    );
    return true;
  } finally {
    conn.release();
  }
};

export const query = async (sql, params = []) => {
  const [rows] = await pool.execute(sql, params);
  return rows;
};

export const queryOne = async (sql, params = []) => {
  const rows = await query(sql, params);
  return rows[0] || null;
};

export const withTransaction = async (fn) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
};

export default pool;

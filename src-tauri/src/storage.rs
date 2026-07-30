use rusqlite::{Connection, params};
use serde::Serialize;
use std::path::PathBuf;

#[derive(Clone, Serialize)]
pub struct StoredBenchmark {
    pub id: i64,
    pub timestamp: i64,
    pub cpu_score: f64,
    pub ram_score: f64,
    pub disk_score: f64,
    pub overall_score: f64,
    pub duration_secs: f64,
    pub aborted: bool,
    pub abort_reason: String,
}

#[derive(Clone, Serialize)]
pub struct StoredAchievement {
    pub id: String,
    pub name: String,
    pub description: String,
    pub icon: String,
    pub unlocked: bool,
    pub unlocked_at: Option<i64>,
}

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn new(appdata: &PathBuf) -> Result<Self, String> {
        let dir = appdata.join("FluxPanel");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = dir.join("fluxpanel.db");
        let conn = Connection::open(&path).map_err(|e| e.to_string())?;

        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS benchmarks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp INTEGER NOT NULL,
                cpu_score REAL NOT NULL,
                ram_score REAL NOT NULL,
                disk_score REAL NOT NULL,
                overall_score REAL NOT NULL,
                duration_secs REAL NOT NULL,
                aborted INTEGER NOT NULL DEFAULT 0,
                abort_reason TEXT NOT NULL DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS achievements (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                icon TEXT NOT NULL DEFAULT '',
                unlocked INTEGER NOT NULL DEFAULT 0,
                unlocked_at INTEGER
            );
            CREATE TABLE IF NOT EXISTS insights (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp INTEGER NOT NULL,
                process_name TEXT NOT NULL,
                pid INTEGER NOT NULL,
                severity TEXT NOT NULL,
                message TEXT NOT NULL,
                metric TEXT NOT NULL,
                current_value REAL NOT NULL,
                baseline_value REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS session_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp INTEGER NOT NULL,
                event_type TEXT NOT NULL,
                message TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'info'
            );"
        ).map_err(|e| e.to_string())?;

        Ok(Database { conn })
    }

    pub fn save_benchmark(&self, result: &crate::benchmark::BenchmarkResult) -> Result<(), String> {
        self.conn.execute(
            "INSERT INTO benchmarks (timestamp, cpu_score, ram_score, disk_score, overall_score, duration_secs, aborted, abort_reason) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                result.timestamp,
                result.cpu_score,
                result.ram_score,
                result.disk_score,
                result.overall_score,
                result.duration_secs,
                result.aborted as i32,
                result.abort_reason,
            ],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_benchmarks(&self) -> Result<Vec<StoredBenchmark>, String> {
        let mut stmt = self.conn.prepare(
            "SELECT id, timestamp, cpu_score, ram_score, disk_score, overall_score, duration_secs, aborted, abort_reason FROM benchmarks ORDER BY timestamp DESC LIMIT 20"
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |row| {
            Ok(StoredBenchmark {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                cpu_score: row.get(2)?,
                ram_score: row.get(3)?,
                disk_score: row.get(4)?,
                overall_score: row.get(5)?,
                duration_secs: row.get(6)?,
                aborted: row.get::<_, i32>(7)? != 0,
                abort_reason: row.get(8)?,
            })
        }).map_err(|e| e.to_string())?;
        let mut results = Vec::new();
        for row in rows {
            results.push(row.map_err(|e| e.to_string())?);
        }
        Ok(results)
    }

    pub fn save_achievements(&self, achievements: &[crate::achievements::Achievement]) -> Result<(), String> {
        for a in achievements {
            self.conn.execute(
                "INSERT OR REPLACE INTO achievements (id, name, description, icon, unlocked, unlocked_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![a.id, a.name, a.description, a.icon, a.unlocked as i32, a.unlocked_at],
            ).map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn load_achievements(&self) -> Result<Vec<StoredAchievement>, String> {
        let mut stmt = self.conn.prepare(
            "SELECT id, name, description, icon, unlocked, unlocked_at FROM achievements ORDER BY id"
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |row| {
            Ok(StoredAchievement {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                icon: row.get(3)?,
                unlocked: row.get::<_, i32>(4)? != 0,
                unlocked_at: row.get(5)?,
            })
        }).map_err(|e| e.to_string())?;
        let mut results = Vec::new();
        for row in rows {
            results.push(row.map_err(|e| e.to_string())?);
        }
        Ok(results)
    }

    pub fn save_insight(&self, insight: &crate::insights::Insight) -> Result<(), String> {
        self.conn.execute(
            "INSERT INTO insights (timestamp, process_name, pid, severity, message, metric, current_value, baseline_value) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                insight.timestamp,
                insight.process_name,
                insight.pid,
                insight.severity,
                insight.message,
                insight.metric,
                insight.current_value,
                insight.baseline_value,
            ],
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_insights(&self) -> Result<Vec<crate::insights::Insight>, String> {
        let mut stmt = self.conn.prepare(
            "SELECT timestamp, process_name, pid, severity, message, metric, current_value, baseline_value FROM insights ORDER BY timestamp DESC LIMIT 50"
        ).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |row| {
            Ok(crate::insights::Insight {
                timestamp: row.get(0)?,
                process_name: row.get(1)?,
                pid: row.get(2)?,
                severity: row.get(3)?,
                message: row.get(4)?,
                metric: row.get(5)?,
                current_value: row.get(6)?,
                baseline_value: row.get(7)?,
            })
        }).map_err(|e| e.to_string())?;
        let mut results = Vec::new();
        for row in rows {
            results.push(row.map_err(|e| e.to_string())?);
        }
        Ok(results)
    }
}

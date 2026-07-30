use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

#[derive(Clone, Serialize)]
pub struct BenchmarkResult {
    pub timestamp: i64,
    pub cpu_score: f64,
    pub ram_score: f64,
    pub disk_score: f64,
    pub overall_score: f64,
    pub duration_secs: f64,
    pub aborted: bool,
    pub abort_reason: String,
}

pub fn run_cpu_stress(duration_secs: u64, abort: &Arc<AtomicBool>) -> f64 {
    let start = Instant::now();
    let mut ops: u64 = 0;
    let deadline = Duration::from_secs(duration_secs);

    while start.elapsed() < deadline {
        if abort.load(Ordering::Relaxed) {
            break;
        }
        for _ in 0..50000 {
            let _ = (ops as f64).sqrt().sin().cos().tan().atan();
            ops += 1;
        }
        if ops > 10_000_000 {
            break;
        }
    }

    let elapsed = start.elapsed().as_secs_f64();
    if elapsed > 0.0 { (ops as f64) / elapsed } else { 0.0 }
}

pub fn run_ram_stress(duration_secs: u64, abort: &Arc<AtomicBool>) -> f64 {
    let start = Instant::now();
    let deadline = Duration::from_secs(duration_secs);
    let mut total_bytes: u64 = 0;

    while start.elapsed() < deadline {
        if abort.load(Ordering::Relaxed) {
            break;
        }
        let size = 4 * 1024 * 1024;
        let mut buf = vec![0u8; size];
        for b in buf.iter_mut() {
            *b = 0xFF;
        }
        total_bytes += size as u64;
        drop(buf);
        thread::sleep(Duration::from_millis(10));
    }

    let elapsed = start.elapsed().as_secs_f64();
    if elapsed > 0.0 { (total_bytes as f64) / elapsed / (1024.0 * 1024.0) } else { 0.0 }
}

pub fn run_disk_stress(duration_secs: u64, abort: &Arc<AtomicBool>) -> f64 {
    let start = Instant::now();
    let deadline = Duration::from_secs(duration_secs);
    let mut total_bytes: u64 = 0;
    let tmp = std::env::temp_dir().join("fluxpanel_bench");
    let _ = std::fs::create_dir_all(&tmp);

    let mut file_idx = 0u64;
    while start.elapsed() < deadline {
        if abort.load(Ordering::Relaxed) {
            break;
        }
        file_idx += 1;
        let path = tmp.join(format!("bench_{}.tmp", file_idx));
        let data = vec![0xABu8; 512 * 1024];
        if let Ok(_) = std::fs::write(&path, &data) {
            total_bytes += data.len() as u64;
            let _ = std::fs::read(&path);
            total_bytes += data.len() as u64;
        }
        let _ = std::fs::remove_file(&path);
        if file_idx > 200 {
            break;
        }
    }

    let _ = std::fs::remove_dir_all(&tmp);
    let elapsed = start.elapsed().as_secs_f64();
    if elapsed > 0.0 { (total_bytes as f64) / elapsed / (1024.0 * 1024.0) } else { 0.0 }
}

pub fn run_full_benchmark(gpu_temp: Option<f32>) -> BenchmarkResult {
    let abort = Arc::new(AtomicBool::new(false));
    let abort_clone = abort.clone();

    let temp_monitor = thread::spawn(move || {
        let safe_threshold = 85.0f32;
        for _ in 0..60 {
            thread::sleep(Duration::from_secs(1));
            if let Some(temp) = gpu_temp {
                if temp >= safe_threshold {
                    abort_clone.store(true, Ordering::Relaxed);
                    eprintln!("[fluxpanel] Benchmark safety abort: GPU temp {}°C >= {}°C", temp, safe_threshold);
                    return Some(format!("GPU temperature {:.0}°C exceeded safe threshold {}°C", temp, safe_threshold));
                }
            }
        }
        None
    });

    let start = Instant::now();
    let cpu_score = run_cpu_stress(5, &abort);
    let ram_score = run_ram_stress(4, &abort);
    let disk_score = run_disk_stress(3, &abort);
    let duration = start.elapsed().as_secs_f64();

    let abort_reason = match temp_monitor.join() {
        Ok(Some(reason)) => reason,
        _ => String::new(),
    };
    let was_aborted = !abort_reason.is_empty();

    let overall = if was_aborted {
        0.0
    } else {
        (cpu_score / 10000.0).min(100.0) * 0.4
            + (ram_score / 1000.0).min(100.0) * 0.35
            + (disk_score / 100.0).min(100.0) * 0.25
    };

    BenchmarkResult {
        timestamp: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64,
        cpu_score,
        ram_score,
        disk_score,
        overall_score: (overall * 10.0).round() / 10.0,
        duration_secs: duration,
        aborted: was_aborted,
        abort_reason,
    }
}

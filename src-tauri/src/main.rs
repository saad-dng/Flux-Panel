// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

fn panic_log_dir() -> PathBuf {
    let base = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    base.join("FluxPanel").join("logs")
}

fn setup_panic_hook() {
    let dir = panic_log_dir();
    let _ = fs::create_dir_all(&dir);

    let log_path = {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        dir.join(format!("crash_{}.log", ts))
    };

    std::panic::set_hook(Box::new(move |info| {
        let msg = format!(
            "[{}] PANIC: {}\n  Location: {:?}\n  Backtrace:\n",
            chrono_or_epoch(),
            info.to_string().trim(),
            info.location()
        );

        let bt = std::backtrace::Backtrace::force_capture();
        let full = format!("{}{:#?}", msg, bt);

        let _ = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)
            .and_then(|mut f| writeln!(f, "{}", full));

        eprintln!("{}", full);
    }));
}

fn chrono_or_epoch() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs().to_string())
        .unwrap_or_else(|_| "unknown".into())
}

fn main() {
    setup_panic_hook();
    fluxpanel_lib::run()
}

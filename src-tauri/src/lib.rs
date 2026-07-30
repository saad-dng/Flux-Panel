use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::LazyLock;
use std::sync::Mutex;
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use sysinfo::{CpuRefreshKind, Disks, Networks, Pid, System};
use tauri::{Emitter, Manager};
use walkdir::WalkDir;

mod gpu;
use gpu::{GpuDetector, GpuMetrics};

mod benchmark;
mod achievements;
mod insights;
mod timeline;
mod storage;

use achievements::AchievementEngine;
use insights::BaselineStore;
use timeline::SessionTimeline;
use storage::Database;

static PREV_NET: LazyLock<Mutex<Option<NetSnapshot>>> =
    LazyLock::new(|| Mutex::new(None));

static CPU_STATIC: OnceLock<CpuStaticInfo> = OnceLock::new();

static GPU_DETECTOR: OnceLock<Mutex<GpuDetector>> = OnceLock::new();

static TEMP_TRACKER: OnceLock<Mutex<TempTracker>> = OnceLock::new();

static PREV_DISK: LazyLock<Mutex<HashMap<u32, (u64, u64)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

static PUBLISHER_CACHE: LazyLock<Mutex<HashMap<String, Option<String>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

static SMART_CACHE: OnceLock<Mutex<Vec<DiskSmart>>> = OnceLock::new();

static DB: OnceLock<Mutex<Database>> = OnceLock::new();
static ACHIEVEMENTS: OnceLock<Mutex<AchievementEngine>> = OnceLock::new();
static BASELINES: LazyLock<Mutex<BaselineStore>> = LazyLock::new(|| Mutex::new(BaselineStore::new()));
static TIMELINE: OnceLock<Mutex<SessionTimeline>> = OnceLock::new();

const PROTECTED_PIDS: &[u32] = &[0, 4];
const PROTECTED_PROCESS_NAMES: &[&str] = &[
    "System", "Idle", "smss.exe", "csrss.exe", "wininit.exe",
    "services.exe", "lsass.exe", "winlogon.exe", "svchost.exe",
];

#[derive(Clone, Serialize)]
pub struct NetSnapshot {
    total_rx: u64,
    total_tx: u64,
}

#[derive(Clone, Serialize)]
pub struct CpuStaticInfo {
    pub brand: String,
    pub physical_cores: u32,
    pub logical_cores: u32,
    pub max_freq_mhz: Option<u64>,
    pub cache_l2_kb: Option<u64>,
    pub cache_l3_kb: Option<u64>,
}

#[derive(Clone, Serialize)]
pub struct DiskInfo {
    name: String,
    mount: String,
    total: u64,
    used: u64,
}

#[derive(Clone, Serialize)]
pub struct ProcessInfo {
    name: String,
    pid: u32,
    cpu: f32,
    memory: u64,
}

#[derive(Clone, Serialize)]
pub struct ProcessInfoExt {
    name: String,
    pid: u32,
    cpu: f32,
    memory: u64,
    disk_read_bytes: u64,
    disk_write_bytes: u64,
    publisher: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct DiskIOSpeed {
    mount: String,
    read_bytes_per_sec: f64,
    write_bytes_per_sec: f64,
}

#[derive(Clone, Serialize)]
pub struct DiskSmart {
    drive: String,
    status: String,
    predicted: bool,
}

#[derive(Clone, Serialize)]
pub struct FolderInfo {
    name: String,
    path: String,
    size_bytes: u64,
}

#[derive(Clone, Serialize, serde::Deserialize)]
pub struct StartupEntry {
    name: String,
    command: String,
    source: String,
    enabled: bool,
}

#[derive(Serialize, serde::Deserialize)]
struct StartupBackup {
    name: String,
    command: String,
    source: String,
    enabled: bool,
    backup_time: String,
}

#[derive(Clone, Serialize)]
pub struct SensorDiagnostic {
    pub name: String,
    pub detected: bool,
    pub source: String,
    pub note: String,
}

#[derive(Clone, Serialize)]
pub struct TempStatus {
    pub cpu_c: Option<f32>,
    pub gpu_c: Option<f32>,
    pub gpu_peak_c: Option<f32>,
    pub gpu_avg_c: Option<f32>,
    pub gpu_min_c: Option<f32>,
}

#[derive(Clone)]
struct TempTracker {
    cpu_c: Option<f32>,
    gpu_c: Option<f32>,
    gpu_peak_c: Option<f32>,
    gpu_avg_c: Option<f32>,
    gpu_min_c: Option<f32>,
    readings: Vec<f32>,
}

impl TempTracker {
    fn new() -> Self {
        TempTracker {
            cpu_c: None,
            gpu_c: None,
            gpu_peak_c: None,
            gpu_avg_c: None,
            gpu_min_c: None,
            readings: Vec::new(),
        }
    }

    fn update(&mut self, gpu_temp: Option<f32>) {
        if let Some(t) = gpu_temp {
            self.readings.push(t);
            if self.readings.len() > 3600 {
                self.readings.remove(0);
            }
            self.gpu_c = Some(t);
            let peak = self.readings.iter().cloned().fold(f32::NEG_INFINITY, f32::max);
            let min = self.readings.iter().cloned().fold(f32::INFINITY, f32::min);
            let avg = self.readings.iter().sum::<f32>() / self.readings.len() as f32;
            self.gpu_peak_c = Some(peak);
            self.gpu_min_c = Some(min);
            self.gpu_avg_c = Some((avg * 10.0).round() / 10.0);
        }
    }
}

#[derive(Clone, Serialize)]
pub struct MetricsUpdate {
    cpu_total: f64,
    cpu_cores: Vec<f64>,
    cpu_frequencies: Vec<u64>,
    cpu_static: CpuStaticInfo,
    top_cpu_process: Option<ProcessInfo>,
    ram_used: u64,
    ram_total: u64,
    ram_cached: u64,
    ram_available: u64,
    ram_free: u64,
    ram_committed: u64,
    disks: Vec<DiskInfo>,
    network_rx: f64,
    network_tx: f64,
    uptime_secs: u64,
    processes: Vec<ProcessInfo>,
    processes_ext: Vec<ProcessInfoExt>,
    gpu: GpuMetrics,
    temperatures: TempStatus,
    sensors: Vec<SensorDiagnostic>,
    disk_io: Vec<DiskIOSpeed>,
    disk_smart: Vec<DiskSmart>,
}

fn query_cpu_static_info() -> CpuStaticInfo {
    let brand = CpuStaticInfo {
        brand: String::new(),
        physical_cores: 0,
        logical_cores: 0,
        max_freq_mhz: None,
        cache_l2_kb: None,
        cache_l3_kb: None,
    };

    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Get-CimInstance -ClassName Win32_Processor | Select-Object Name, MaxClockSpeed, L2CacheSize, L3CacheSize, NumberOfCores, NumberOfLogicalProcessors | ConvertTo-Json -Compress",
        ])
        .output();

    let json_str = match output {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).to_string();
            if s.trim().is_empty() { return brand; }
            s
        }
        _ => return brand,
    };

    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct WmiProc {
        #[serde(default)]
        Name: Option<String>,
        #[serde(default)]
        MaxClockSpeed: Option<u64>,
        #[serde(default)]
        L2CacheSize: Option<u64>,
        #[serde(default)]
        L3CacheSize: Option<u64>,
        #[serde(default)]
        NumberOfCores: Option<u32>,
        #[serde(default)]
        NumberOfLogicalProcessors: Option<u32>,
    }

    let parsed: serde_json::Result<WmiProc> = serde_json::from_str(json_str.trim());
    let parsed: serde_json::Result<WmiProc> = parsed.or_else(|_| {
        match serde_json::from_str::<Vec<WmiProc>>(json_str.trim()) {
            Ok(arr) => Ok(arr.into_iter().next().unwrap_or(WmiProc {
                Name: None,
                MaxClockSpeed: None,
                L2CacheSize: None,
                L3CacheSize: None,
                NumberOfCores: None,
                NumberOfLogicalProcessors: None,
            })),
            Err(e) => Err(e),
        }
    });

    match parsed {
        Ok(wmi) => {
            eprintln!(
                "[fluxpanel] WMI CPU: brand={:?} max_freq={:?} L2={:?}KB L3={:?}KB cores={:?}/{:?}",
                wmi.Name, wmi.MaxClockSpeed, wmi.L2CacheSize, wmi.L3CacheSize,
                wmi.NumberOfCores, wmi.NumberOfLogicalProcessors
            );
            CpuStaticInfo {
                brand: wmi.Name.unwrap_or_default(),
                physical_cores: wmi.NumberOfCores.unwrap_or(0),
                logical_cores: wmi.NumberOfLogicalProcessors.unwrap_or(0),
                max_freq_mhz: wmi.MaxClockSpeed,
                cache_l2_kb: wmi.L2CacheSize,
                cache_l3_kb: wmi.L3CacheSize,
            }
        }
        Err(e) => {
            eprintln!("[fluxpanel] WMI CPU query failed: {e}");
            brand
        }
    }
}

fn query_memory_wmi() -> (u64, u64) {
    let output = Command::new("powershell")
        .args([
            "-NoProfile", "-NonInteractive", "-Command",
            "Get-CimInstance Win32_OperatingSystem | Select-Object FreePhysicalMemory, FreeVirtualMemory, TotalVirtualMemorySize | ConvertTo-Json -Compress"
        ])
        .output();

    let json_str = match output {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).to_string();
            if s.trim().is_empty() { return (0, 0); }
            s
        }
        _ => return (0, 0),
    };

    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct WmiMem {
        #[serde(default)]
        FreePhysicalMemory: Option<u64>,
        #[serde(default)]
        FreeVirtualMemory: Option<u64>,
        #[serde(default)]
        TotalVirtualMemorySize: Option<u64>,
    }

    let parsed: serde_json::Result<WmiMem> = serde_json::from_str(json_str.trim());
    let parsed = parsed.or_else(|_| {
        match serde_json::from_str::<Vec<WmiMem>>(json_str.trim()) {
            Ok(arr) => Ok(arr.into_iter().next().unwrap_or(WmiMem {
                FreePhysicalMemory: None,
                FreeVirtualMemory: None,
                TotalVirtualMemorySize: None,
            })),
            Err(e) => Err(e),
        }
    });

    match parsed {
        Ok(wmi) => {
            let free_phys_kb = wmi.FreePhysicalMemory.unwrap_or(0);
            let free_virt_kb = wmi.FreeVirtualMemory.unwrap_or(0);
            let total_virt_kb = wmi.TotalVirtualMemorySize.unwrap_or(0);
            let free_bytes = free_phys_kb * 1024;
            let committed = total_virt_kb.saturating_sub(free_virt_kb) * 1024;
            (free_bytes, committed)
        }
        Err(e) => {
            eprintln!("[fluxpanel] WMI memory query failed: {e}");
            (0, 0)
        }
    }
}

fn query_publisher(exe_path: &str) -> Option<String> {
    let escaped = exe_path.replace('\'', "''");
    let ps_cmd = format!("(Get-Item -LiteralPath '{}').VersionInfo.CompanyName", escaped);
    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
        .output();
    match output {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
            if s.is_empty() || s.contains("Cannot find path") {
                None
            } else {
                Some(s)
            }
        }
        _ => None,
    }
}

fn get_or_query_publisher(exe_path: &std::path::Path) -> Option<String> {
    let path_str = exe_path.to_string_lossy().to_string();
    if path_str.is_empty() {
        return None;
    }
    {
        let cache = PUBLISHER_CACHE.lock().unwrap();
        if let Some(v) = cache.get(&path_str) {
            return v.clone();
        }
    }
    let value = query_publisher(&path_str);
    {
        let mut cache = PUBLISHER_CACHE.lock().unwrap();
        cache.insert(path_str, value.clone());
    }
    value
}

fn query_disk_io_speed() -> Vec<DiskIOSpeed> {
    let output = Command::new("powershell")
        .args([
            "-NoProfile", "-NonInteractive", "-Command",
            "Get-CimInstance -ClassName Win32_PerfFormattedData_PerfDisk_LogicalDisk | Select-Object Name, DiskReadBytesPerSec, DiskWriteBytesPerSec | ConvertTo-Json -Compress"
        ])
        .output();

    let json_str = match output {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).to_string();
            if s.trim().is_empty() { return vec![]; }
            s
        }
        _ => return vec![],
    };

    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct DiskIoEntry {
        #[serde(default)]
        Name: Option<String>,
        #[serde(default)]
        DiskReadBytesPerSec: Option<u64>,
        #[serde(default)]
        DiskWriteBytesPerSec: Option<u64>,
    }

    let entries: Vec<DiskIoEntry> = serde_json::from_str(json_str.trim()).unwrap_or_else(|_| {
        serde_json::from_str::<DiskIoEntry>(json_str.trim())
            .map(|e| vec![e])
            .unwrap_or_default()
    });

    entries
        .into_iter()
        .filter_map(|e| {
            let name = e.Name?;
            if name.eq_ignore_ascii_case("_Total") || name.eq_ignore_ascii_case("Total") {
                return None;
            }
            Some(DiskIOSpeed {
                mount: name,
                read_bytes_per_sec: e.DiskReadBytesPerSec.unwrap_or(0) as f64,
                write_bytes_per_sec: e.DiskWriteBytesPerSec.unwrap_or(0) as f64,
            })
        })
        .collect()
}

fn query_smart_status() -> Vec<DiskSmart> {
    let output = Command::new("powershell")
        .args([
            "-NoProfile", "-NonInteractive", "-Command",
            "Get-CimInstance -Namespace root\\wmi -ClassName MSStorageDriver_FailurePredictStatus | Select-Object InstanceName, PredictFailure, Reason | ConvertTo-Json -Compress"
        ])
        .output();

    let json_str = match output {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).to_string();
            if s.trim().is_empty() { return vec![]; }
            s
        }
        _ => return vec![],
    };

    #[derive(serde::Deserialize)]
    #[allow(non_snake_case, dead_code)]
    struct SmartEntry {
        #[serde(default)]
        InstanceName: Option<String>,
        #[serde(default)]
        PredictFailure: Option<bool>,
        #[serde(default)]
        Reason: Option<u32>,
    }

    let entries: Vec<SmartEntry> = serde_json::from_str(json_str.trim()).unwrap_or_else(|_| {
        serde_json::from_str::<SmartEntry>(json_str.trim())
            .map(|e| vec![e])
            .unwrap_or_default()
    });

    let result: Vec<DiskSmart> = entries
        .into_iter()
        .filter_map(|e| {
            let instance = e.InstanceName?;
            let drive = instance.rsplit('\\').next().unwrap_or(&instance).to_string();
            let predicted = e.PredictFailure.unwrap_or(false);
            let status = if predicted {
                "Predicted Fail".to_string()
            } else {
                "OK".to_string()
            };
            Some(DiskSmart {
                drive,
                status,
                predicted,
            })
        })
        .collect();

    if result.is_empty() {
        vec![DiskSmart {
            drive: "N/A".into(),
            status: "Not Available".into(),
            predicted: false,
        }]
    } else {
        result
    }
}

fn build_sensors(gpu: &GpuMetrics) -> Vec<SensorDiagnostic> {
    vec![
        SensorDiagnostic {
            name: "CPU Usage".into(),
            detected: true,
            source: "sysinfo".into(),
            note: "Always available".into(),
        },
        SensorDiagnostic {
            name: "CPU Frequency (per-core)".into(),
            detected: true,
            source: "sysinfo".into(),
            note: "Per-core MHz via CpuRefreshKind::everything()".into(),
        },
        SensorDiagnostic {
            name: "CPU Temperature".into(),
            detected: false,
            source: "WMI / ACPI".into(),
            note: "Not available — no thermal zone exposed on this hardware. Requires kernel driver (LibreHardwareMonitor) for v1+".into(),
        },
        SensorDiagnostic {
            name: "GPU Detection".into(),
            detected: gpu.present,
            source: "WMI Win32_VideoController".into(),
            note: if gpu.present {
                format!("{} {} detected", gpu.vendor, gpu.name)
            } else {
                "No GPU found via WMI".into()
            },
        },
        SensorDiagnostic {
            name: "GPU Utilization".into(),
            detected: gpu.utilization_pct.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "WMI PerfCounters".into() },
            note: if gpu.utilization_pct.is_some() { "Polling every 1s".into() } else { "Not supported on this GPU".into() },
        },
        SensorDiagnostic {
            name: "GPU VRAM".into(),
            detected: gpu.vram_total_mb.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "WMI Win32_VideoController".into() },
            note: if let Some(t) = gpu.vram_total_mb {
                format!("{} MB total", t)
            } else {
                "Not supported on this GPU".into()
            },
        },
        SensorDiagnostic {
            name: "GPU Temperature".into(),
            detected: gpu.temperature_c.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: if gpu.temperature_c.is_some() { "Polling every 1s".into() } else { "Not available without NVML".into() },
        },
        SensorDiagnostic {
            name: "GPU Power Draw".into(),
            detected: gpu.power_draw_watts.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: String::new(),
        },
        SensorDiagnostic {
            name: "GPU Fan Speed".into(),
            detected: gpu.fan_speed_pct.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: String::new(),
        },
        SensorDiagnostic {
            name: "GPU Core Clock".into(),
            detected: gpu.core_clock_mhz.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: if let Some(m) = gpu.max_core_clock_mhz {
                format!("Max: {} MHz", m)
            } else {
                String::new()
            },
        },
        SensorDiagnostic {
            name: "GPU Memory Clock".into(),
            detected: gpu.memory_clock_mhz.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: String::new(),
        },
        SensorDiagnostic {
            name: "GPU Encoder Usage".into(),
            detected: gpu.encoder_usage_pct.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: String::new(),
        },
        SensorDiagnostic {
            name: "GPU Decoder Usage".into(),
            detected: gpu.decoder_usage_pct.is_some(),
            source: if gpu.vendor == "NVIDIA" { "NVML (nvidia-smi)".into() } else { "Not available".into() },
            note: String::new(),
        },
        SensorDiagnostic {
            name: "CPU Cores / Cache".into(),
            detected: true,
            source: "WMI Win32_Processor".into(),
            note: String::new(),
        },
        SensorDiagnostic {
            name: "RAM Usage".into(),
            detected: true,
            source: "sysinfo".into(),
            note: "Always available".into(),
        },
        SensorDiagnostic {
            name: "Memory Detail".into(),
            detected: true,
            source: "sysinfo + WMI".into(),
            note: "Available, free, cached, committed".into(),
        },
        SensorDiagnostic {
            name: "Disk Usage".into(),
            detected: true,
            source: "sysinfo".into(),
            note: "Always available".into(),
        },
        SensorDiagnostic {
            name: "Disk I/O Speed".into(),
            detected: true,
            source: "WMI PerfCounters".into(),
            note: "Per-disk read/write bytes/sec".into(),
        },
        SensorDiagnostic {
            name: "Disk SMART".into(),
            detected: true,
            source: "WMI MSStorageDriver_FailurePredictStatus".into(),
            note: "Failure prediction status per physical drive".into(),
        },
        SensorDiagnostic {
            name: "Disk Folder Scan".into(),
            detected: true,
            source: "walkdir".into(),
            note: "On-demand recursive folder size scan".into(),
        },
        SensorDiagnostic {
            name: "Network Throughput".into(),
            detected: true,
            source: "sysinfo".into(),
            note: "Delta per second".into(),
        },
        SensorDiagnostic {
            name: "Motherboard / VRM Temperature".into(),
            detected: false,
            source: "Kernel driver".into(),
            note: "Not available in v1. Requires LibreHardwareMonitor or similar kernel driver".into(),
        },
        SensorDiagnostic {
            name: "Per-Process Publisher".into(),
            detected: true,
            source: "PowerShell Get-Item".into(),
            note: "Cached company name per executable path".into(),
        },
        SensorDiagnostic {
            name: "Process Kill (protected list)".into(),
            detected: true,
            source: "taskkill".into(),
            note: format!("{} PIDs, {} names protected", PROTECTED_PIDS.len(), PROTECTED_PROCESS_NAMES.len()),
        },
    ]
}

fn poll_metrics(detector: &mut GpuDetector) -> MetricsUpdate {
    let mut sys = System::new_all();
    let mut disks = Disks::new_with_refreshed_list();
    let mut networks = Networks::new_with_refreshed_list();

    std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
    sys.refresh_cpu_specifics(CpuRefreshKind::everything());
    sys.refresh_memory();
    disks.refresh(true);
    networks.refresh(true);
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

    let cpu_total = sys.global_cpu_usage() as f64;
    let cpu_cores: Vec<f64> = sys.cpus().iter().map(|c| c.cpu_usage() as f64).collect();
    let cpu_frequencies: Vec<u64> = sys.cpus().iter().map(|c| c.frequency()).collect();

    let ram_used = sys.used_memory();
    let ram_total = sys.total_memory();
    let ram_available = sys.available_memory();
    let (ram_free_bytes, ram_committed_bytes) = query_memory_wmi();
    let ram_cached = ram_available.saturating_sub(ram_free_bytes);

    let disks_info: Vec<DiskInfo> = disks
        .iter()
        .map(|d| {
            let name = d.name().to_string_lossy().to_string();
            let mount = d.mount_point().to_string_lossy().to_string();
            DiskInfo {
                name,
                mount,
                total: d.total_space(),
                used: d.total_space() - d.available_space(),
            }
        })
        .collect();

    let mut current_rx = 0u64;
    let mut current_tx = 0u64;
    for (_name, data) in &networks {
        current_rx += data.total_received();
        current_tx += data.total_transmitted();
    }

    let mut prev_lock = PREV_NET.lock().unwrap();
    let (net_rx, net_tx) = match prev_lock.as_ref() {
        Some(p) => {
            let rx = (current_rx.saturating_sub(p.total_rx)) as f64;
            let tx = (current_tx.saturating_sub(p.total_tx)) as f64;
            (rx, tx)
        }
        None => (0.0, 0.0),
    };
    *prev_lock = Some(NetSnapshot {
        total_rx: current_rx,
        total_tx: current_tx,
    });

    let uptime_secs = System::uptime();

    let (processes, processes_ext): (Vec<ProcessInfo>, Vec<ProcessInfoExt>) = sys
        .processes()
        .iter()
        .map(|(_pid, proc_)| {
            let name = proc_.name().to_string_lossy().to_string();
            let pid = proc_.pid().as_u32();
            let cpu = proc_.cpu_usage();
            let memory = proc_.memory();

            let pi = ProcessInfo {
                name: name.clone(),
                pid,
                cpu,
                memory,
            };

            let disk_usage = proc_.disk_usage();
            let disk_read = disk_usage.total_read_bytes;
            let disk_write = disk_usage.total_written_bytes;

            let mut prev_map = PREV_DISK.lock().unwrap();
            let (delta_r, delta_w) = match prev_map.get(&pid) {
                Some(&(pr, pw)) => (disk_read.saturating_sub(pr), disk_write.saturating_sub(pw)),
                None => (0, 0),
            };
            prev_map.insert(pid, (disk_read, disk_write));
            drop(prev_map);

            let publisher = proc_.exe().and_then(get_or_query_publisher);

            let ext = ProcessInfoExt {
                name,
                pid,
                cpu,
                memory,
                disk_read_bytes: delta_r,
                disk_write_bytes: delta_w,
                publisher,
            };

            (pi, ext)
        })
        .unzip();

    let top_cpu_process = processes
        .iter()
        .max_by(|a, b| a.cpu.partial_cmp(&b.cpu).unwrap_or(std::cmp::Ordering::Equal))
        .cloned();

    let cpu_static = CPU_STATIC.get().cloned().unwrap_or(CpuStaticInfo {
        brand: String::new(),
        physical_cores: 0,
        logical_cores: 0,
        max_freq_mhz: None,
        cache_l2_kb: None,
        cache_l3_kb: None,
    });

    let gpu = detector.poll();
    let gpu_temp = gpu.temperature_c;
    let sensors = build_sensors(&gpu);

    let mut tracker = TEMP_TRACKER.get().expect("TempTracker not initialized").lock().unwrap();
    tracker.update(gpu_temp);
    let temperatures = TempStatus {
        cpu_c: tracker.cpu_c,
        gpu_c: tracker.gpu_c,
        gpu_peak_c: tracker.gpu_peak_c,
        gpu_avg_c: tracker.gpu_avg_c,
        gpu_min_c: tracker.gpu_min_c,
    };
    drop(tracker);

    let disk_io = query_disk_io_speed();

    let disk_smart = SMART_CACHE
        .get()
        .and_then(|c| c.lock().ok())
        .map(|g| g.clone())
        .unwrap_or_default();

    MetricsUpdate {
        cpu_total,
        cpu_cores,
        cpu_frequencies,
        cpu_static,
        top_cpu_process,
        ram_used,
        ram_total,
        ram_cached,
        ram_available,
        ram_free: ram_free_bytes,
        ram_committed: ram_committed_bytes,
        disks: disks_info,
        network_rx: net_rx,
        network_tx: net_tx,
        uptime_secs,
        processes,
        processes_ext,
        gpu,
        temperatures,
        sensors,
        disk_io,
        disk_smart,
    }
}

#[tauri::command]
async fn scan_folders(path: String) -> Result<Vec<FolderInfo>, String> {
    let handle = std::thread::spawn(move || {
        let mut folders = Vec::new();
        let mut total_visited = 0u64;
        let limit = 50_000u64;

        let top_entries: Vec<_> = WalkDir::new(&path)
            .max_depth(1)
            .min_depth(1)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_type().is_dir())
            .filter(|e| {
                let name = e.file_name().to_string_lossy();
                !name.starts_with('.') && !name.starts_with('$')
            })
            .collect();

        for entry in top_entries {
            if total_visited >= limit {
                break;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let entry_path = entry.path().to_path_buf();
            let mut size = 0u64;

            let remaining = (limit - total_visited) as usize;
            for walk in WalkDir::new(&entry_path)
                .max_depth(4)
                .into_iter()
                .take(remaining)
            {
                total_visited += 1;
                if total_visited > limit {
                    break;
                }
                let walk_entry = match walk {
                    Ok(e) => e,
                    Err(_) => continue,
                };
                if walk_entry.depth() > 0 {
                    let fname = walk_entry.file_name().to_string_lossy();
                    if fname.starts_with('.') || fname.starts_with('$') {
                        continue;
                    }
                }
                if walk_entry.file_type().is_file() {
                    if let Ok(meta) = walk_entry.metadata() {
                        size += meta.len();
                    }
                }
            }

            folders.push(FolderInfo {
                name,
                path: entry_path.to_string_lossy().to_string(),
                size_bytes: size,
            });
        }

        folders.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        folders.truncate(20);
        folders
    });

    handle.join().map_err(|_| "Folder scan thread panicked".to_string())
}

#[tauri::command]
fn kill_process(pid: u32) -> Result<(), String> {
    if PROTECTED_PIDS.contains(&pid) {
        return Err(format!("PID {} is a system process and cannot be killed", pid));
    }

    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

    if let Some(process) = sys.process(Pid::from_u32(pid)) {
        let name = process.name().to_string_lossy().to_lowercase();
        if PROTECTED_PROCESS_NAMES.iter().any(|n| n.to_lowercase() == name) {
            return Err(format!("Process '{}' is protected and cannot be killed", name));
        }
    }

    let output = Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/F"])
        .output()
        .map_err(|e| format!("Failed to execute taskkill: {}", e))?;

    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("Failed to kill PID {}: {}", pid, stderr))
    }
}

fn find_newest_backup(dir: &std::path::Path, name: &str) -> Result<String, String> {
    let prefix = format!("{}_", name);
    let mut candidates: Vec<(std::path::PathBuf, SystemTime)> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(dir) {
        for de in rd.flatten() {
            let fname = de.file_name().to_string_lossy().to_string();
            if fname.starts_with(&prefix) && fname.ends_with(".json") {
                if let Ok(meta) = de.metadata() {
                    if let Ok(modified) = meta.modified() {
                        candidates.push((de.path(), modified));
                    }
                }
            }
        }
    }
    candidates.sort_by(|a, b| b.1.cmp(&a.1));
    candidates
        .into_iter()
        .next()
        .map(|(p, _)| p.to_string_lossy().to_string())
        .ok_or_else(|| format!("No backup found for '{}'", name))
}

#[tauri::command]
fn read_startup_entries() -> Vec<StartupEntry> {
    let mut entries = Vec::new();

    let reg_query = |path: &str, source: &str| -> Vec<StartupEntry> {
        let ps = format!(
            "$p = Get-ItemProperty -Path '{}' -ErrorAction SilentlyContinue; \
             if ($p) {{ $p.PSObject.Properties | Where-Object {{ $_.Name -notlike 'PS*' }} | \
             ForEach-Object {{ [PSCustomObject]@{{Name=$_.Name;Value=$_.Value}} }} | \
             ConvertTo-Json -Compress }} else {{ '[]' }}",
            path
        );
        let mut result = Vec::new();
        if let Ok(o) = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps])
            .output()
        {
            if o.status.success() {
                let s = String::from_utf8_lossy(&o.stdout).to_string();
                if let Ok(list) = serde_json::from_str::<Vec<serde_json::Value>>(&s) {
                    for item in list {
                        let name = item.get("Name").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let command = item.get("Value").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if !name.is_empty() {
                            result.push(StartupEntry { name, command, source: source.to_string(), enabled: true });
                        }
                    }
                }
            }
        }
        result
    };

    entries.extend(reg_query(
        r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Run",
        "HKCU-Run",
    ));
    entries.extend(reg_query(
        r"HKLM:\Software\Microsoft\Windows\CurrentVersion\Run",
        "HKLM-Run",
    ));

    if let Ok(apdata) = std::env::var("APPDATA") {
        let startup_folder = format!(r"{}\Microsoft\Windows\Start Menu\Programs\Startup", apdata);
        if let Ok(dir) = std::fs::read_dir(&startup_folder) {
            for de in dir.flatten() {
                let fname = de.file_name().to_string_lossy().to_string();
                if fname.ends_with(".lnk") {
                    entries.push(StartupEntry {
                        name: fname.trim_end_matches(".lnk").to_string(),
                        command: de.path().to_string_lossy().to_string(),
                        source: "StartupFolder".to_string(),
                        enabled: true,
                    });
                } else if fname.ends_with(".lnk.disabled") {
                    entries.push(StartupEntry {
                        name: fname.trim_end_matches(".lnk.disabled").to_string(),
                        command: de.path().to_string_lossy().to_string(),
                        source: "StartupFolder".to_string(),
                        enabled: false,
                    });
                }
            }
        }
    }

    entries
}

#[tauri::command]
fn toggle_startup_entry(entry: StartupEntry, enable: bool) -> Result<String, String> {
    let backup_dir = std::env::temp_dir().join("fluxpanel-startup-backups");
    std::fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Failed to create backup dir: {}", e))?;

    if enable {
        let backup_path = find_newest_backup(&backup_dir, &entry.name)?;
        let backup_json =
            std::fs::read_to_string(&backup_path).map_err(|e| format!("Failed to read backup: {}", e))?;
        let backup: StartupBackup =
            serde_json::from_str(&backup_json).map_err(|e| format!("Failed to parse backup: {}", e))?;

        match backup.source.as_str() {
            "HKCU-Run" | "HKLM-Run" => {
                let reg_path = if backup.source == "HKCU-Run" {
                    r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
                } else {
                    r"HKLM:\Software\Microsoft\Windows\CurrentVersion\Run"
                };
                let ne = backup.name.replace('\'', "''");
                let ce = backup.command.replace('\'', "''");
                let ps = format!("New-ItemProperty -Path '{}' -Name '{}' -Value '{}' -PropertyType String -Force", reg_path, ne, ce);
                let o = Command::new("powershell")
                    .args(["-NoProfile", "-NonInteractive", "-Command", &ps])
                    .output()
                    .map_err(|e| format!("PowerShell error: {}", e))?;
                if !o.status.success() {
                    return Err(format!("Failed to restore registry entry: {}", String::from_utf8_lossy(&o.stderr)));
                }
            }
            "StartupFolder" => {
                let lnk_path = backup.command.trim_end_matches(".disabled");
                std::fs::rename(&backup.command, lnk_path)
                    .map_err(|e| format!("Failed to restore shortcut: {}", e))?;
            }
            _ => return Err(format!("Unknown source: {}", backup.source)),
        }

        Ok(backup_path)
    } else {
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis();
        let backup_path = backup_dir.join(format!("{}_{}.json", entry.name, ts));
        let backup = StartupBackup {
            name: entry.name.clone(),
            command: entry.command.clone(),
            source: entry.source.clone(),
            enabled: true,
            backup_time: ts.to_string(),
        };
        let backup_json = serde_json::to_string(&backup)
            .map_err(|e| format!("Failed to serialize backup: {}", e))?;
        std::fs::write(&backup_path, &backup_json)
            .map_err(|e| format!("Failed to write backup: {}", e))?;

        match entry.source.as_str() {
            "HKCU-Run" | "HKLM-Run" => {
                let reg_path = if entry.source == "HKCU-Run" {
                    r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
                } else {
                    r"HKLM:\Software\Microsoft\Windows\CurrentVersion\Run"
                };
                let ne = entry.name.replace('\'', "''");
                let ps = format!("Remove-ItemProperty -Path '{}' -Name '{}' -ErrorAction SilentlyContinue", reg_path, ne);
                let o = Command::new("powershell")
                    .args(["-NoProfile", "-NonInteractive", "-Command", &ps])
                    .output()
                    .map_err(|e| format!("PowerShell error: {}", e))?;
                if !o.status.success() {
                    return Err(format!("Failed to remove registry entry: {}", String::from_utf8_lossy(&o.stderr)));
                }
            }
            "StartupFolder" => {
                let disabled = format!("{}.disabled", entry.command);
                std::fs::rename(&entry.command, &disabled)
                    .map_err(|e| format!("Failed to disable shortcut: {}", e))?;
            }
            _ => return Err(format!("Unknown source: {}", entry.source)),
        }

        Ok(backup_path.to_string_lossy().to_string())
    }
}

#[tauri::command]
fn restore_startup_backup(backup_path: String) -> Result<(), String> {
    let backup_json =
        std::fs::read_to_string(&backup_path).map_err(|e| format!("Failed to read backup: {}", e))?;
    let backup: StartupBackup =
        serde_json::from_str(&backup_json).map_err(|e| format!("Failed to parse backup: {}", e))?;

    match backup.source.as_str() {
        "HKCU-Run" | "HKLM-Run" => {
            let reg_path = if backup.source == "HKCU-Run" {
                r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
            } else {
                r"HKLM:\Software\Microsoft\Windows\CurrentVersion\Run"
            };
            let ne = backup.name.replace('\'', "''");
            let ce = backup.command.replace('\'', "''");
            let ps = format!("New-ItemProperty -Path '{}' -Name '{}' -Value '{}' -PropertyType String -Force", reg_path, ne, ce);
            let o = Command::new("powershell")
                .args(["-NoProfile", "-NonInteractive", "-Command", &ps])
                .output()
                .map_err(|e| format!("PowerShell error: {}", e))?;
            if !o.status.success() {
                return Err(format!("Failed to restore registry entry: {}", String::from_utf8_lossy(&o.stderr)));
            }
        }
        "StartupFolder" => {
            let lnk_path = backup.command.trim_end_matches(".disabled");
            std::fs::rename(&backup.command, lnk_path)
                .map_err(|e| format!("Failed to restore shortcut: {}", e))?;
        }
        _ => return Err(format!("Unknown source: {}", backup.source)),
    }

    let _ = std::fs::remove_file(&backup_path);
    Ok(())
}

#[tauri::command]
fn export_metrics_json(metrics_json: String, path: String) -> Result<(), String> {
    std::fs::write(&path, &metrics_json).map_err(|e| format!("Failed to write JSON: {}", e))
}

#[tauri::command]
fn export_metrics_csv(csv: String, path: String) -> Result<(), String> {
    std::fs::write(&path, &csv).map_err(|e| format!("Failed to write CSV: {}", e))
}

#[tauri::command]
fn save_widget_config(data: String) -> Result<(), String> {
    let appdata = std::env::var("APPDATA").map_err(|_| "APPDATA not set".to_string())?;
    let dir = std::path::Path::new(&appdata).join("FluxPanel");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join("widgets.json"), &data).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn load_widget_config() -> Result<String, String> {
    let appdata = std::env::var("APPDATA").map_err(|_| "APPDATA not set".to_string())?;
    let path = std::path::Path::new(&appdata).join("FluxPanel").join("widgets.json");
    std::fs::read_to_string(&path).map_err(|e| format!("No config found: {}", e))
}

#[tauri::command]
fn set_click_through(app: tauri::AppHandle, label: String, enabled: bool) -> Result<(), String> {
    let w = app.get_webview_window(&label)
        .ok_or_else(|| format!("Window '{}' not found", label))?;
    w.set_ignore_cursor_events(enabled).map_err(|e| e.to_string())?;
    Ok(())
}

fn widget_url_for(app: &tauri::AppHandle, route: &str) -> tauri::WebviewUrl {
    if std::env::var("TAURI_DEV").is_ok() {
        let base = app.config().build.dev_url.clone()
            .unwrap_or_else(|| "http://localhost:1420".parse().unwrap());
        let full = format!("{}/{}", base.as_str().trim_end_matches('/'), route);
        eprintln!("[fluxpanel] Widget/overlay URL (dev): {}", full);
        tauri::WebviewUrl::External(full.parse().unwrap())
    } else {
        eprintln!("[fluxpanel] Widget/overlay URL (prod): tauri://localhost/{}", route);
        tauri::WebviewUrl::App(route.into())
    }
}

#[tauri::command]
fn create_widget_window(
    app: tauri::AppHandle,
    label: String,
    route: String,
    x: i32,
    y: i32,
    w: u32,
    h: u32,
) -> Result<(), String> {
    if app.get_webview_window(&label).is_some() {
        return Ok(());
    }
    let title = label.replace("widget-", "Flux ");
    eprintln!("[fluxpanel] Creating widget window: label={} route={} title={} x={} y={} w={} h={}", label, route, title, x, y, w, h);
    match tauri::WebviewWindowBuilder::new(&app, &label, widget_url_for(&app, &route))
        .title(&title)
        .position(x as f64, y as f64)
        .inner_size(w as f64, h as f64)
        .decorations(false)
        .always_on_top(true)
        .resizable(false)
        .skip_taskbar(true)
        .build()
    {
        Ok(win) => {
            eprintln!("[fluxpanel] Widget '{}' created OK, title from builder='{}'", label, win.title().unwrap_or_default());
            Ok(())
        }
        Err(e) => {
            eprintln!("[fluxpanel] Widget '{}' creation FAILED: {}", label, e);
            Err(e.to_string())
        }
    }
}

#[tauri::command]
fn create_overlay_window(app: tauri::AppHandle) -> Result<(), String> {
    if app.get_webview_window("overlay").is_some() {
        let w = app.get_webview_window("overlay").unwrap();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let win = tauri::WebviewWindowBuilder::new(&app, "overlay", widget_url_for(&app, "overlay"))
        .inner_size(300.0, 160.0)
        .decorations(false)
        .always_on_top(true)
        .resizable(false)
        .skip_taskbar(true)
        .transparent(true)
        .center()
        .build()
        .map_err(|e| e.to_string())?;
    let _ = win.set_ignore_cursor_events(true);
    Ok(())
}

#[tauri::command]
fn toggle_overlay(app: tauri::AppHandle) -> Result<bool, String> {
    if let Some(w) = app.get_webview_window("overlay") {
        let visible = w.is_visible().map_err(|e| e.to_string())?;
        if visible {
            w.hide().map_err(|e| e.to_string())?;
            Ok(false)
        } else {
            w.show().map_err(|e| e.to_string())?;
            w.set_focus().map_err(|e| e.to_string())?;
            Ok(true)
        }
    } else {
        create_overlay_window(app)?;
        Ok(true)
    }
}

#[tauri::command]
fn hide_overlay(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("overlay") {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

// New commands for Prompt 9 features

#[tauri::command]
fn run_benchmark() -> Result<benchmark::BenchmarkResult, String> {
    let gpu_temp = {
        let det = GPU_DETECTOR.get().ok_or("GPU detector not initialized")?;
        let mut det = det.lock().map_err(|e| e.to_string())?;
        det.poll().temperature_c
    };
    let result = benchmark::run_full_benchmark(gpu_temp);

    if let Some(db) = DB.get() {
        let db = db.lock().map_err(|e| e.to_string())?;
        let _ = db.save_benchmark(&result);
    }

    if !result.aborted {
        if let Some(tl) = TIMELINE.get() {
            let mut tl = tl.lock().map_err(|e| e.to_string())?;
            tl.push("benchmark", &format!("Benchmark completed: score {:.1}", result.overall_score), "info");
        }
    } else {
        if let Some(tl) = TIMELINE.get() {
            let mut tl = tl.lock().map_err(|e| e.to_string())?;
            tl.push("benchmark_abort", &format!("Benchmark aborted: {}", result.abort_reason), "warning");
        }
    }

    Ok(result)
}

#[tauri::command]
fn get_benchmark_results() -> Result<Vec<storage::StoredBenchmark>, String> {
    let db = DB.get().ok_or("Database not initialized")?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.get_benchmarks()
}

#[tauri::command]
fn get_achievements() -> Result<Vec<storage::StoredAchievement>, String> {
    let db = DB.get().ok_or("Database not initialized")?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.load_achievements()
}

#[tauri::command]
fn get_session_events() -> Result<Vec<timeline::SessionEvent>, String> {
    let tl = TIMELINE.get().ok_or("Timeline not initialized")?;
    let tl = tl.lock().map_err(|e| e.to_string())?;
    Ok(tl.all())
}

#[tauri::command]
fn get_insights() -> Result<Vec<insights::Insight>, String> {
    let db = DB.get().ok_or("Database not initialized")?;
    let db = db.lock().map_err(|e| e.to_string())?;
    db.get_insights()
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) -> Result<(), String> {
    let path = std::env::current_exe().map_err(|e| e.to_string())?;
    let _ = Command::new(&path).spawn();
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn shutdown_app(app: tauri::AppHandle) -> Result<(), String> {
    app.exit(0);
    Ok(())
}

// Startup self-check commands

#[derive(Clone, Serialize)]
pub struct StartupCheckResult {
    pub webview2_ok: bool,
    pub webview2_message: String,
    pub sqlite_writable: bool,
    pub sqlite_message: String,
    pub admin_sensors_available: bool,
    pub admin_sensors_message: String,
    pub is_admin: bool,
}

#[tauri::command]
fn run_startup_checks() -> StartupCheckResult {
    let is_admin = is_running_as_admin();

    let webview2 = check_webview2();
    let sqlite = check_sqlite_writable();
    let admin_sensors = check_admin_sensors(is_admin);

    StartupCheckResult {
        webview2_ok: webview2.0,
        webview2_message: webview2.1,
        sqlite_writable: sqlite.0,
        sqlite_message: sqlite.1,
        admin_sensors_available: admin_sensors.0,
        admin_sensors_message: admin_sensors.1,
        is_admin,
    }
}

#[tauri::command]
fn relaunch_as_admin() -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let status = std::process::Command::new("powershell")
        .args([
            "-NoProfile",
            "-Command",
            &format!("Start-Process -Verb RunAs -FilePath '{}'", exe.to_string_lossy()),
        ])
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        std::process::exit(0);
    }
    Ok(())
}

fn is_running_as_admin() -> bool {
    std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", "[bool](New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)"])
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim() == "True")
        .unwrap_or(false)
}

fn check_webview2() -> (bool, String) {
    let check = std::process::Command::new("powershell")
        .args([
            "-NoProfile", "-NonInteractive", "-Command",
            "Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\ClientState\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -Name 'pv' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty 'pv'"
        ])
        .output();
    match check {
        Ok(o) if o.status.success() => {
            let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
            if s.is_empty() {
                (false, "WebView2 runtime not found. FluxPanel requires WebView2.".into())
            } else {
                (true, format!("WebView2 runtime detected (version: {})", s))
            }
        }
        _ => (true, "WebView2 check skipped (non-fatal, assuming present)".into()),
    }
}

fn check_sqlite_writable() -> (bool, String) {
    let base = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = base.join("FluxPanel");
    let test_path = dir.join(".writetest");
    match std::fs::create_dir_all(&dir) {
        Ok(_) => match std::fs::write(&test_path, b"ok") {
            Ok(_) => {
                let _ = std::fs::remove_file(&test_path);
                (true, "SQLite data directory is writable".into())
            }
            Err(e) => (false, format!("SQLite data directory is NOT writable: {}", e)),
        },
        Err(e) => (false, format!("Cannot create SQLite data directory: {}", e)),
    }
}

fn check_admin_sensors(is_admin: bool) -> (bool, String) {
    if !is_admin {
        return (false, "Not running as Administrator — sensor access may be limited. Some WMI queries (SMART, Disk I/O, memory details) may fail or return partial data. Relaunch as Administrator for full sensor access.".into());
    }
    (true, "Running as Administrator — all sensors available".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            greet,
            scan_folders,
            kill_process,
            read_startup_entries,
            toggle_startup_entry,
            restore_startup_backup,
            export_metrics_json,
            export_metrics_csv,
            save_widget_config,
            load_widget_config,
            set_click_through,
            create_widget_window,
            create_overlay_window,
            toggle_overlay,
            hide_overlay,
            run_benchmark,
            get_benchmark_results,
            get_achievements,
            get_session_events,
            get_insights,
            restart_app,
            shutdown_app,
            run_startup_checks,
            relaunch_as_admin,
        ])
        .setup(|app| {
            let _ = CPU_STATIC.set(query_cpu_static_info());
            let detector = GpuDetector::new();
            let _ = GPU_DETECTOR.set(Mutex::new(detector));
            let _ = TEMP_TRACKER.set(Mutex::new(TempTracker::new()));
            let _ = SMART_CACHE.set(Mutex::new(query_smart_status()));

            let appdata = std::env::var("APPDATA").unwrap_or_else(|_| std::env::temp_dir().to_string_lossy().to_string());
            let appdata_path = std::path::PathBuf::from(&appdata);
            if let Ok(db) = Database::new(&appdata_path) {
                let _ = DB.set(Mutex::new(db));
            }

            let _ = ACHIEVEMENTS.set(Mutex::new(AchievementEngine::new()));
            let _ = TIMELINE.set(Mutex::new(SessionTimeline::new()));

            if let Some(db) = DB.get() {
                if let Ok(db) = db.lock() {
                    if let Ok(stored) = db.load_achievements() {
                        if let Some(ach) = ACHIEVEMENTS.get() {
                            if let Ok(mut ach) = ach.lock() {
                                for sa in stored {
                                    if let Some(a) = ach.achievements.iter_mut().find(|a| a.id == sa.id) {
                                        a.unlocked = sa.unlocked;
                                        a.unlocked_at = sa.unlocked_at;
                                    }
                                }
                            }
                        }
                    }
                }
            }

            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                let mut det = GPU_DETECTOR.get().expect("GPU_DETECTOR not initialized").lock().unwrap();
                let metrics = poll_metrics(&mut det);
                let gpu_temp = metrics.gpu.temperature_c;
                drop(det);

                let now = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_secs() as i64;

                let process_count = metrics.processes.len();

                if let Some(tl) = TIMELINE.get() {
                    if let Ok(mut tl) = tl.lock() {
                        if metrics.cpu_total > 90.0 {
                            tl.push("cpu_spike", &format!("CPU spike: {:.1}%", metrics.cpu_total), "warning");
                        }
                        if let Some(t) = gpu_temp {
                            if t > 80.0 {
                                tl.push("gpu_temp", &format!("GPU temperature: {:.0}°C", t), "warning");
                            }
                        }
                    }
                }

                {
                    let mut baselines = BASELINES.lock().unwrap();
                    let procs: Vec<(String, u32, f64, u64, u64, u64)> = metrics.processes_ext.iter()
                        .map(|p| (p.name.clone(), p.pid, p.cpu as f64, p.memory, p.disk_read_bytes, p.disk_write_bytes))
                        .collect();
                    baselines.update(&procs, metrics.cpu_total, metrics.ram_used, metrics.ram_total, gpu_temp);

                    let insights = baselines.generate_insights(&procs, metrics.cpu_total, metrics.ram_used, metrics.ram_total, gpu_temp, now);

                    if !insights.is_empty() {
                        if let Some(db) = DB.get() {
                            if let Ok(db) = db.lock() {
                                for ins in &insights {
                                    let _ = db.save_insight(ins);
                                }
                            }
                        }
                        if let Some(tl) = TIMELINE.get() {
                            if let Ok(mut tl) = tl.lock() {
                                tl.push("insight", &format!("{} new insight(s) generated", insights.len()), "info");
                            }
                        }
                    }
                }

                {
                    let ram_pct = if metrics.ram_total > 0 { (metrics.ram_used as f64 / metrics.ram_total as f64) * 100.0 } else { 0.0 };
                    let disk_pcts: Vec<f64> = metrics.disks.iter()
                        .map(|d| if d.total > 0 { (d.used as f64 / d.total as f64) * 100.0 } else { 0.0 })
                        .collect();

                    if let Some(ach) = ACHIEVEMENTS.get() {
                        if let Ok(mut ach) = ach.lock() {
                            let new_ach = ach.check_and_unlock(
                                metrics.uptime_secs,
                                metrics.cpu_total,
                                gpu_temp,
                                ram_pct,
                                &disk_pcts,
                                process_count,
                                None, // benchmark_score - set from command
                                0, // insight_count - updated per-cycle
                                now,
                            );
                            if !new_ach.is_empty() {
                                if let Some(db) = DB.get() {
                                    if let Ok(db) = db.lock() {
                                        let _ = db.save_achievements(&ach.achievements);
                                    }
                                }
                                for a in &new_ach {
                                    if let Some(tl) = TIMELINE.get() {
                                        if let Ok(mut tl) = tl.lock() {
                                            tl.push("achievement", &format!("Achievement unlocked: {}", a.name), "success");
                                        }
                                    }
                                    eprintln!("[fluxpanel] Achievement unlocked: {} — {}", a.name, a.description);
                                }
                            }
                        }
                    }
                }

                let _ = handle.emit("metrics-update", metrics);
                std::thread::sleep(Duration::from_secs(1));
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

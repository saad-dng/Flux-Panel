use serde::Serialize;
use std::process::Command;

#[derive(Clone, Serialize)]
pub struct GpuMetrics {
    pub present: bool,
    pub name: String,
    pub vendor: String,
    pub driver_version: Option<String>,
    pub vram_total_mb: Option<u64>,
    pub vram_used_mb: Option<u64>,
    pub utilization_pct: Option<f32>,
    pub temperature_c: Option<f32>,
    pub power_draw_watts: Option<f32>,
    pub power_limit_watts: Option<f32>,
    pub fan_speed_pct: Option<f32>,
    pub core_clock_mhz: Option<u32>,
    pub memory_clock_mhz: Option<u32>,
    pub max_core_clock_mhz: Option<u32>,
    pub max_memory_clock_mhz: Option<u32>,
    pub encoder_usage_pct: Option<f32>,
    pub decoder_usage_pct: Option<f32>,
}

impl GpuMetrics {
    fn empty() -> Self {
        GpuMetrics {
            present: false,
            name: String::new(),
            vendor: String::new(),
            driver_version: None,
            vram_total_mb: None,
            vram_used_mb: None,
            utilization_pct: None,
            temperature_c: None,
            power_draw_watts: None,
            power_limit_watts: None,
            fan_speed_pct: None,
            core_clock_mhz: None,
            memory_clock_mhz: None,
            max_core_clock_mhz: None,
            max_memory_clock_mhz: None,
            encoder_usage_pct: None,
            decoder_usage_pct: None,
        }
    }
}

#[derive(Clone)]
pub struct GpuDetector {
    has_nvidia: bool,
    static_base: GpuMetrics,
    poll_count: u32,
}

impl GpuDetector {
    pub fn new() -> Self {
        let (has_nvidia, base) = Self::detect_via_wmi();
        let static_base = if has_nvidia {
            // Query nvidia-smi once for static info
            let nv = Self::query_nvidia_static();
            if nv.name.is_empty() {
                // nvidia-smi failed but WMI said NVIDIA — use WMI name
                GpuMetrics {
                    present: true,
                    name: base.name.clone(),
                    vendor: "NVIDIA".to_string(),
                    ..GpuMetrics::empty()
                }
            } else {
                nv
            }
        } else {
            base
        };

        eprintln!(
            "[fluxpanel] GPU detected: vendor={} name={}",
            static_base.vendor, static_base.name
        );

        GpuDetector {
            has_nvidia,
            static_base,
            poll_count: 0,
        }
    }

    pub fn poll(&mut self) -> GpuMetrics {
        self.poll_count += 1;
        if !self.has_nvidia {
            return self.static_base.clone();
        }
        // Poll nvidia-smi every poll cycle (1s cadence is fine on modern HW)
        self.poll_nvidia()
    }

    fn detect_via_wmi() -> (bool, GpuMetrics) {
        let output = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command",
                "Get-CimInstance -ClassName Win32_VideoController | Select-Object Name, AdapterRAM, DriverVersion | ConvertTo-Json -Compress"
            ])
            .output();

        let json_str = match output {
            Ok(o) if o.status.success() => {
                let s = String::from_utf8_lossy(&o.stdout).to_string();
                if s.trim().is_empty() { return (false, GpuMetrics::empty()); }
                s
            }
            _ => return (false, GpuMetrics::empty()),
        };

        #[derive(serde::Deserialize)]
        #[allow(non_snake_case)]
        struct WmiVideo {
            #[serde(default)]
            Name: Option<String>,
            #[serde(default)]
            AdapterRAM: Option<u64>,
            #[serde(default)]
            DriverVersion: Option<String>,
        }

        let parsed: serde_json::Result<Vec<WmiVideo>> = serde_json::from_str(json_str.trim());
        let videos = match parsed {
            Ok(v) => v,
            Err(_) => {
                // Single object
                let single: serde_json::Result<WmiVideo> = serde_json::from_str(json_str.trim());
                match single {
                    Ok(s) => vec![s],
                    Err(e) => {
                        eprintln!("[fluxpanel] WMI GPU parse failed: {e}");
                        return (false, GpuMetrics::empty());
                    }
                }
            }
        };

        for v in &videos {
            let name = v.Name.as_deref().unwrap_or("");
            let upper = name.to_uppercase();
            let is_nvidia = upper.contains("NVIDIA");
            let adapter_ram = v.AdapterRAM;
            if name.is_empty() {
                continue;
            }

            let metrics = GpuMetrics {
                present: true,
                name: name.to_string(),
                vendor: if is_nvidia { "NVIDIA".to_string() } else { "Unknown".to_string() },
                driver_version: v.DriverVersion.clone(),
                vram_total_mb: adapter_ram.map(|b| b / 1_048_576),
                ..GpuMetrics::empty()
            };

            eprintln!(
                "[fluxpanel] WMI GPU found: name={} vendor={} vram={:?}MB",
                metrics.name, metrics.vendor, metrics.vram_total_mb
            );

            return (is_nvidia, metrics);
        }

        (false, GpuMetrics::empty())
    }

    fn query_nvidia_static() -> GpuMetrics {
        let output = Command::new("nvidia-smi")
            .args(["--query-gpu=name,driver_version,memory.total,power.limit,clocks.max.graphics,clocks.max.memory",
                   "--format=csv,noheader,nounits"])
            .output();

        let line = match output {
            Ok(o) if o.status.success() => {
                let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
                if s.is_empty() { return GpuMetrics::empty(); }
                s
            }
            _ => return GpuMetrics::empty(),
        };

        // Format: "NVIDIA GeForce RTX 5060, 610.47, 8151, 145.00, 3090, 14001"
        let parts: Vec<&str> = line.split(", ").collect();
        if parts.len() < 6 {
            eprintln!("[fluxpanel] nvidia-smi static parse failed: line={line}");
            return GpuMetrics::empty();
        }

        let name = parts[0].to_string();
        let driver = parts[1].to_string();
        let vram_mb = parts[2].parse::<u64>().ok();
        let power_limit = parts[3].parse::<f32>().ok();
        let max_core = parts[4].parse::<u32>().ok();
        let max_mem = parts[5].parse::<u32>().ok();

        eprintln!(
            "[fluxpanel] NVML static: name={} driver={} vram={:?}MB power_limit={:?}W core_max={:?}MHz mem_max={:?}MHz",
            name, driver, vram_mb, power_limit, max_core, max_mem
        );

        GpuMetrics {
            present: true,
            name,
            vendor: "NVIDIA".to_string(),
            driver_version: Some(driver),
            vram_total_mb: vram_mb,
            power_limit_watts: power_limit,
            max_core_clock_mhz: max_core,
            max_memory_clock_mhz: max_mem,
            ..GpuMetrics::empty()
        }
    }

    fn poll_nvidia(&self) -> GpuMetrics {
        let output = Command::new("nvidia-smi")
            .args(["--query-gpu=utilization.gpu,memory.used,temperature.gpu,power.draw,fan.speed,clocks.current.graphics,clocks.current.memory,utilization.encoder,utilization.decoder",
                   "--format=csv,noheader,nounits"])
            .output();

        let line = match output {
            Ok(o) if o.status.success() => {
                let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
                if s.is_empty() { return self.static_base.clone(); }
                s
            }
            _ => return self.static_base.clone(),
        };

        let parts: Vec<&str> = line.split(", ").collect();
        if parts.len() < 9 {
            return self.static_base.clone();
        }

        let mut m = self.static_base.clone();
        m.utilization_pct = parts[0].parse::<f32>().ok();
        m.vram_used_mb = parts[1].parse::<u64>().ok();
        m.temperature_c = parts[2].parse::<f32>().ok();
        m.power_draw_watts = parts[3].parse::<f32>().ok();
        m.fan_speed_pct = parts[4].parse::<f32>().ok();
        m.core_clock_mhz = parts[5].parse::<u32>().ok();
        m.memory_clock_mhz = parts[6].parse::<u32>().ok();
        m.encoder_usage_pct = parts[7].parse::<f32>().ok();
        m.decoder_usage_pct = parts[8].parse::<f32>().ok();
        m
    }
}

use serde::Serialize;
use std::collections::HashMap;

#[derive(Clone, Serialize)]
pub struct Insight {
    pub timestamp: i64,
    pub process_name: String,
    pub pid: u32,
    pub severity: String,
    pub message: String,
    pub metric: String,
    pub current_value: f64,
    pub baseline_value: f64,
}

pub struct BaselineStore {
    pub process_baselines: HashMap<u32, ProcessBaseline>,
    pub system_baselines: SystemBaselines,
}

#[derive(Clone)]
pub struct ProcessBaseline {
    pub cpu_samples: Vec<f64>,
    pub ram_samples: Vec<f64>,
    pub disk_read_samples: Vec<f64>,
    pub disk_write_samples: Vec<f64>,
}

#[derive(Clone)]
pub struct SystemBaselines {
    pub cpu_total_samples: Vec<f64>,
    pub ram_used_samples: Vec<f64>,
    pub gpu_temp_samples: Vec<f32>,
}

impl BaselineStore {
    pub fn new() -> Self {
        BaselineStore {
            process_baselines: HashMap::new(),
            system_baselines: SystemBaselines {
                cpu_total_samples: Vec::new(),
                ram_used_samples: Vec::new(),
                gpu_temp_samples: Vec::new(),
            },
        }
    }

    pub fn update(
        &mut self,
        processes: &[(String, u32, f64, u64, u64, u64)],
        cpu_total: f64,
        ram_used: u64,
        ram_total: u64,
        gpu_temp: Option<f32>,
    ) {
        self.system_baselines.cpu_total_samples.push(cpu_total);
        let ram_pct = if ram_total > 0 { (ram_used as f64 / ram_total as f64) * 100.0 } else { 0.0 };
        self.system_baselines.ram_used_samples.push(ram_pct);
        if let Some(t) = gpu_temp {
            self.system_baselines.gpu_temp_samples.push(t);
        }

        let max_samples = 300;
        if self.system_baselines.cpu_total_samples.len() > max_samples {
            self.system_baselines.cpu_total_samples.drain(0..self.system_baselines.cpu_total_samples.len() - max_samples);
        }
        if self.system_baselines.ram_used_samples.len() > max_samples {
            self.system_baselines.ram_used_samples.drain(0..self.system_baselines.ram_used_samples.len() - max_samples);
        }
        if self.system_baselines.gpu_temp_samples.len() > max_samples {
            self.system_baselines.gpu_temp_samples.drain(0..self.system_baselines.gpu_temp_samples.len() - max_samples);
        }

        for (_name, pid, cpu, _ram_bytes, _disk_read, _disk_write) in processes {
            let entry = self.process_baselines.entry(*pid).or_insert(ProcessBaseline {
                cpu_samples: Vec::new(),
                ram_samples: Vec::new(),
                disk_read_samples: Vec::new(),
                disk_write_samples: Vec::new(),
            });
            entry.cpu_samples.push(*cpu);
            for samples in [&mut entry.cpu_samples, &mut entry.ram_samples, &mut entry.disk_read_samples, &mut entry.disk_write_samples] {
                if samples.len() > max_samples {
                    samples.drain(0..samples.len() - max_samples);
                }
            }
        }
    }

    pub fn generate_insights(&self, processes: &[(String, u32, f64, u64, u64, u64)], cpu_total: f64, ram_used: u64, ram_total: u64, gpu_temp: Option<f32>, now: i64) -> Vec<Insight> {
        let mut insights = Vec::new();

        let baseline_cpu = Self::mean(&self.system_baselines.cpu_total_samples);
        if baseline_cpu > 5.0 {
            let cpu_ratio = cpu_total / baseline_cpu;
            if cpu_ratio > 2.0 && cpu_total > 50.0 {
                insights.push(Insight {
                    timestamp: now,
                    process_name: "System".into(),
                    pid: 0,
                    severity: "warning".into(),
                    message: format!("System CPU usage ({:.1}%) is {:.1}x higher than its baseline ({:.1}%)", cpu_total, cpu_ratio, baseline_cpu),
                    metric: "cpu_total".into(),
                    current_value: cpu_total,
                    baseline_value: baseline_cpu,
                });
            }
        }

        let ram_pct = if ram_total > 0 { (ram_used as f64 / ram_total as f64) * 100.0 } else { 0.0 };
        let baseline_ram = Self::mean(&self.system_baselines.ram_used_samples);
        if baseline_ram > 1.0 && ram_pct > baseline_ram + 15.0 && ram_pct > 70.0 {
            insights.push(Insight {
                timestamp: now,
                process_name: "System".into(),
                pid: 0,
                severity: "warning".into(),
                message: format!("RAM usage ({:.1}%) is significantly above baseline ({:.1}%)", ram_pct, baseline_ram),
                metric: "ram_pct".into(),
                current_value: ram_pct,
                baseline_value: baseline_ram,
            });
        }

        if let Some(temp) = gpu_temp {
            let baseline_gpu = Self::f32_mean(&self.system_baselines.gpu_temp_samples);
            if baseline_gpu > 10.0 {
                let temp_diff = temp - baseline_gpu;
                if temp_diff > 10.0 && temp > 65.0 {
                    insights.push(Insight {
                        timestamp: now,
                        process_name: "GPU".into(),
                        pid: 0,
                        severity: "warning".into(),
                        message: format!("GPU temperature ({:.0}°C) is {:.0}°C above baseline ({:.0}°C)", temp, temp_diff, baseline_gpu),
                        metric: "gpu_temp".into(),
                        current_value: temp as f64,
                        baseline_value: baseline_gpu as f64,
                    });
                }
            }
        }

        for (name, pid, cpu, _ram_bytes, _disk_read, _disk_write) in processes {
            if let Some(baseline) = self.process_baselines.get(pid) {
                let cpu_mean = Self::mean(&baseline.cpu_samples);
                if cpu_mean > 0.5 && *cpu > cpu_mean * 2.5 && *cpu > 20.0 {
                    insights.push(Insight {
                        timestamp: now,
                        process_name: name.clone(),
                        pid: *pid,
                        severity: "info".into(),
                        message: format!("Process '{}' is using {:.1}% CPU ({:.1}x its baseline of {:.1}%)", name, cpu, *cpu / cpu_mean, cpu_mean),
                        metric: "cpu".into(),
                        current_value: *cpu,
                        baseline_value: cpu_mean,
                    });
                }
            }
        }

        insights.truncate(10);
        insights
    }

    fn mean(samples: &[f64]) -> f64 {
        if samples.is_empty() { return 0.0; }
        let sum: f64 = samples.iter().sum();
        sum / samples.len() as f64
    }

    fn f32_mean(samples: &[f32]) -> f32 {
        if samples.is_empty() { return 0.0; }
        let sum: f32 = samples.iter().sum();
        sum / samples.len() as f32
    }
}

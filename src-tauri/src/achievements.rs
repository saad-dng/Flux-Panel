use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize, Deserialize)]
pub struct Achievement {
    pub id: String,
    pub name: String,
    pub description: String,
    pub icon: String,
    pub unlocked: bool,
    pub unlocked_at: Option<i64>,
}

pub struct AchievementEngine {
    pub achievements: Vec<Achievement>,
}

impl AchievementEngine {
    pub fn new() -> Self {
        AchievementEngine {
            achievements: vec![
                Achievement {
                    id: "uptime_1h".into(),
                    name: "First Hour".into(),
                    description: "Reach 1 hour of system uptime".into(),
                    icon: "clock".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "uptime_24h".into(),
                    name: "Day of Service".into(),
                    description: "Reach 24 hours of system uptime".into(),
                    icon: "calendar".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "cpu_100".into(),
                    name: "Full Throttle".into(),
                    description: "CPU usage reaches 100%".into(),
                    icon: "flame".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "gpu_85c".into(),
                    name: "Hot Stuff".into(),
                    description: "GPU temperature exceeds 85°C".into(),
                    icon: "thermometer".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "benchmark_done".into(),
                    name: "Benchmarked".into(),
                    description: "Complete a benchmark run".into(),
                    icon: "trophy".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "benchmark_90".into(),
                    name: "Top Score".into(),
                    description: "Achieve an overall benchmark score of 90+".into(),
                    icon: "star".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "ram_90".into(),
                    name: "Memory Hog".into(),
                    description: "RAM usage exceeds 90%".into(),
                    icon: "memory-stick".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "disk_full".into(),
                    name: "Disk Hoarder".into(),
                    description: "Any disk reaches 95% usage".into(),
                    icon: "hard-drive".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "process_500".into(),
                    name: "Heavy Load".into(),
                    description: "500+ processes running simultaneously".into(),
                    icon: "list".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
                Achievement {
                    id: "first_insight".into(),
                    name: "Insightful".into(),
                    description: "Receive your first insight".into(),
                    icon: "lightbulb".into(),
                    unlocked: false,
                    unlocked_at: None,
                },
            ],
        }
    }

    pub fn check_and_unlock(
        &mut self,
        uptime_secs: u64,
        cpu_total: f64,
        gpu_temp: Option<f32>,
        ram_pct: f64,
        disk_pcts: &[f64],
        process_count: usize,
        benchmark_score: Option<f64>,
        insight_count: usize,
        now: i64,
    ) -> Vec<Achievement> {
        let mut unlocked = Vec::new();

        let rules: Vec<(&str, bool)> = vec![
            ("uptime_1h", uptime_secs >= 3600),
            ("uptime_24h", uptime_secs >= 86400),
            ("cpu_100", (cpu_total - 99.0).abs() < 1.0 || cpu_total >= 99.5),
            ("gpu_85c", gpu_temp.map_or(false, |t| t >= 85.0)),
            ("benchmark_done", benchmark_score.is_some()),
            ("benchmark_90", benchmark_score.map_or(false, |s| s >= 90.0)),
            ("ram_90", ram_pct >= 90.0),
            ("disk_full", disk_pcts.iter().any(|&p| p >= 95.0)),
            ("process_500", process_count >= 500),
            ("first_insight", insight_count >= 1),
        ];

        for (id, condition) in rules {
            if !condition { continue; }
            if let Some(a) = self.achievements.iter_mut().find(|a| a.id == id) {
                if !a.unlocked {
                    a.unlocked = true;
                    a.unlocked_at = Some(now);
                    unlocked.push(a.clone());
                }
            }
        }

        unlocked
    }
}

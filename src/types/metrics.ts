export interface CpuStaticInfo {
  brand: string;
  physical_cores: number;
  logical_cores: number;
  max_freq_mhz: number | null;
  cache_l2_kb: number | null;
  cache_l3_kb: number | null;
}

export interface GpuMetrics {
  present: boolean;
  name: string;
  vendor: string;
  driver_version: string | null;
  vram_total_mb: number | null;
  vram_used_mb: number | null;
  utilization_pct: number | null;
  temperature_c: number | null;
  power_draw_watts: number | null;
  power_limit_watts: number | null;
  fan_speed_pct: number | null;
  core_clock_mhz: number | null;
  memory_clock_mhz: number | null;
  max_core_clock_mhz: number | null;
  max_memory_clock_mhz: number | null;
  encoder_usage_pct: number | null;
  decoder_usage_pct: number | null;
}

export interface TempStatus {
  cpu_c: number | null;
  gpu_c: number | null;
  gpu_peak_c: number | null;
  gpu_avg_c: number | null;
  gpu_min_c: number | null;
}

export interface SensorDiagnostic {
  name: string;
  detected: boolean;
  source: string;
  note: string;
}

export interface DiskInfo {
  name: string;
  mount: string;
  total: number;
  used: number;
}

export interface ProcessInfo {
  name: string;
  pid: number;
  cpu: number;
  memory: number;
}

export interface ProcessInfoExt {
  name: string;
  pid: number;
  cpu: number;
  memory: number;
  disk_read_bytes: number;
  disk_write_bytes: number;
  publisher: string | null;
}

export interface DiskIOSpeed {
  mount: string;
  read_bytes_per_sec: number;
  write_bytes_per_sec: number;
}

export interface DiskSmart {
  drive: string;
  status: string;
  predicted: boolean;
}

export interface FolderInfo {
  name: string;
  path: string;
  size_bytes: number;
}

export interface StartupEntry {
  name: string;
  command: string;
  source: string;
  enabled: boolean;
}

export interface MetricsUpdate {
  cpu_total: number;
  cpu_cores: number[];
  cpu_frequencies: number[];
  cpu_static: CpuStaticInfo;
  top_cpu_process: ProcessInfo | null;
  ram_used: number;
  ram_total: number;
  ram_cached: number;
  ram_available: number;
  ram_free: number;
  ram_committed: number;
  processes_ext: ProcessInfoExt[];
  disk_io: DiskIOSpeed[];
  disk_smart: DiskSmart[];
  disks: DiskInfo[];
  network_rx: number;
  network_tx: number;
  uptime_secs: number;
  processes: ProcessInfo[];
  gpu: GpuMetrics;
  temperatures: TempStatus;
  sensors: SensorDiagnostic[];
}

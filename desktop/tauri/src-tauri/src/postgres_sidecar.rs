// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

//! Embedded PostgreSQL for packaged desktop (port of Electron `postgres-sidecar.js`).

use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::thread;
use std::time::{Duration, Instant};

const POSTGRES_USER: &str = "open_trading";
const START_READY_TIMEOUT_MS: u64 = 30_000;

fn bin_name(command: &str) -> String {
    if cfg!(windows) {
        format!("{command}.exe")
    } else {
        command.to_string()
    }
}

/// Embedded Postgres lifecycle for packaged Tauri builds.
pub struct PostgresSidecar {
    user_data_path: PathBuf,
    resources_path: PathBuf,
    port: u16,
    pg_data: PathBuf,
    logs_dir: PathBuf,
    init_flag: PathBuf,
    running: bool,
}

impl PostgresSidecar {
    /// Creates a sidecar bound to writable user data and read-only resources.
    pub fn new(user_data_path: PathBuf, resources_path: PathBuf, port: u16) -> Self {
        let pg_data = user_data_path.join("postgres-data");
        let logs_dir = user_data_path.join("logs");
        let init_flag = user_data_path.join(".initialized");
        Self {
            user_data_path,
            resources_path,
            port,
            pg_data,
            logs_dir,
            init_flag,
            running: false,
        }
    }

    fn postgres_dir(&self) -> PathBuf {
        self.resources_path.join("binaries/postgres")
    }

    fn template_archive_path(&self) -> PathBuf {
        self.resources_path.join("postgres-template.tar.gz")
    }

    fn bin(&self, command: &str) -> PathBuf {
        self.postgres_dir().join("bin").join(bin_name(command))
    }

    /// True when bundled `pg_ctl` is present.
    pub fn is_available(&self) -> bool {
        self.bin("pg_ctl").is_file()
    }

    fn process_env(&self) -> Vec<(String, String)> {
        let pg_root = self.postgres_dir();
        let bin_dir = pg_root.join("bin");
        let lib_dir = pg_root.join("lib");
        let mut env: Vec<(String, String)> = std::env::vars().collect();
        env.push(("PGDATA".into(), self.pg_data.to_string_lossy().into_owned()));
        let path_key = if cfg!(windows) { "Path" } else { "PATH" };
        let current_path = std::env::var_os(path_key).unwrap_or_default();
        let sep = if cfg!(windows) { ";" } else { ":" };
        let new_path = format!(
            "{}{sep}{}",
            bin_dir.display(),
            current_path.to_string_lossy()
        );
        env.retain(|(k, _)| k != path_key && k != "PATH" && k != "Path");
        env.push((path_key.into(), new_path));
        if !cfg!(windows) {
            let current_ld = std::env::var("LD_LIBRARY_PATH").unwrap_or_default();
            let ld = if current_ld.is_empty() {
                lib_dir.to_string_lossy().into_owned()
            } else {
                format!("{}:{current_ld}", lib_dir.display())
            };
            env.retain(|(k, _)| k != "LD_LIBRARY_PATH");
            env.push(("LD_LIBRARY_PATH".into(), ld));
        }
        let _ = &self.user_data_path;
        env
    }

    fn run(&self, command: &str, args: &[&str]) -> Result<(), String> {
        let status = Command::new(self.bin(command))
            .args(args)
            .envs(self.process_env())
            .status()
            .map_err(|e| format!("[{command}] {e}"))?;
        if status.success() {
            Ok(())
        } else {
            Err(format!("[{command}] exited with {status}"))
        }
    }

    fn wait_ready(&self, timeout_ms: u64) -> bool {
        let deadline = Instant::now() + Duration::from_millis(timeout_ms);
        let port = self.port.to_string();
        while Instant::now() < deadline {
            // Unix socket first (matches initdb auth-local=trust); TCP can false-negative.
            if self
                .run("pg_isready", &["-p", &port, "-U", POSTGRES_USER])
                .is_ok()
            {
                return true;
            }
            if self
                .run(
                    "pg_isready",
                    &["-h", "localhost", "-p", &port, "-U", POSTGRES_USER],
                )
                .is_ok()
            {
                return true;
            }
            thread::sleep(Duration::from_millis(250));
        }
        false
    }

    fn is_ready_now(&self) -> bool {
        self.wait_ready(1_000)
    }

    fn clear_stale_pid_if_needed(&self) {
        let pid_file = self.pg_data.join("postmaster.pid");
        if !pid_file.is_file() {
            return;
        }
        let opts_file = self.pg_data.join("postmaster.opts");
        match fs::remove_file(&pid_file) {
            Ok(()) => {
                let _ = fs::remove_file(opts_file);
                eprintln!("[postgres] Removed stale postmaster.pid before startup");
            }
            Err(err) => {
                eprintln!("[postgres] Could not remove stale postmaster.pid: {err}");
            }
        }
    }

    fn start_server(&mut self) -> Result<(), String> {
        fs::create_dir_all(&self.logs_dir).map_err(|e| e.to_string())?;
        let log_file = self.logs_dir.join("postgres.log");
        let port_arg = format!("-p {}", self.port);
        let pg_data = self.pg_data.to_string_lossy().into_owned();
        let log_path = log_file.to_string_lossy().into_owned();
        match self.run(
            "pg_ctl",
            &[
                "-D", &pg_data, "-l", &log_path, "-o", &port_arg, "-w", "start",
            ],
        ) {
            Ok(()) => {}
            Err(err) => {
                if self.is_ready_now() {
                    eprintln!("[postgres] Existing server detected; reusing running instance");
                } else {
                    return Err(err);
                }
            }
        }
        self.running = true;
        Ok(())
    }

    fn materialize_from_template(&self) -> Result<bool, String> {
        let archive = self.template_archive_path();
        if !archive.is_file() {
            return Ok(false);
        }
        fs::create_dir_all(&self.pg_data).map_err(|e| e.to_string())?;
        let status = Command::new("tar")
            .args([
                "-xzf",
                &archive.to_string_lossy(),
                "-C",
                &self.pg_data.to_string_lossy(),
            ])
            .status()
            .map_err(|e| format!("tar extract failed: {e}"))?;
        if !status.success() {
            return Err(format!("tar extract exited with {status}"));
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mut perms = fs::metadata(&self.pg_data)
                .map_err(|e| e.to_string())?
                .permissions();
            perms.set_mode(0o700);
            fs::set_permissions(&self.pg_data, perms).map_err(|e| e.to_string())?;
        }
        if !self.pg_data.join("PG_VERSION").is_file() {
            return Err("Extracted postgres template is invalid (missing PG_VERSION)".into());
        }
        Ok(true)
    }

    fn start_from_template(&mut self, on_status: &dyn Fn(&str)) -> Result<(), String> {
        on_status("Setting up database…");
        if !self.materialize_from_template()? {
            return Err(format!(
                "postgres-template.tar.gz not found: {}",
                self.template_archive_path().display()
            ));
        }
        self.start_server()?;
        if !self.wait_ready(START_READY_TIMEOUT_MS) {
            return Err("PostgreSQL failed to start after template extract".into());
        }
        fs::write(&self.init_flag, chrono_like_now()).map_err(|e| e.to_string())?;
        println!("[postgres] Database ready from bundled template");
        Ok(())
    }

    /// Starts embedded Postgres (materialize template on first run).
    pub fn start(&mut self, on_status: &dyn Fn(&str)) -> Result<(), String> {
        if !self.is_available() {
            return Err(format!(
                "Embedded PostgreSQL binaries not found: {}",
                self.bin("pg_ctl").display()
            ));
        }
        let needs_init = !self.pg_data.join("PG_VERSION").is_file();
        if needs_init {
            return self.start_from_template(on_status);
        }
        on_status("Starting postgres…");
        if !self.is_ready_now() {
            self.clear_stale_pid_if_needed();
        }
        self.start_server()?;
        if !self.wait_ready(START_READY_TIMEOUT_MS) {
            return Err("PostgreSQL failed to start".into());
        }
        println!("[postgres] Server ready");
        Ok(())
    }

    /// Stops the embedded server if this instance started it.
    pub fn stop(&mut self) {
        if !self.is_available() || !self.running {
            return;
        }
        if !self.pg_data.join("PG_VERSION").is_file() {
            return;
        }
        let pg_data = self.pg_data.to_string_lossy().into_owned();
        match self.run("pg_ctl", &["-D", &pg_data, "-m", "fast", "stop"]) {
            Ok(()) => println!("[postgres] Server stopped"),
            Err(err) => eprintln!("[postgres] Stop failed: {err}"),
        }
        self.running = false;
    }
}

fn chrono_like_now() -> String {
    // ISO-ish UTC without chrono crate dependency.
    use std::time::SystemTime;
    let secs = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

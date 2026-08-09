// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

const { execFile, execFileSync } = require("child_process");
const { promisify } = require("util");
const fs = require("fs");
const path = require("path");
const tar = require("tar");

const execFileAsync = promisify(execFile);

const POSTGRES_USER = "open_trading";
const START_READY_TIMEOUT_MS = 30_000;

function binName(command) {
  return process.platform === "win32" ? `${command}.exe` : command;
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

class PostgresSidecar {
  constructor({ userDataPath, resourcesPath, port }) {
    this.userDataPath = userDataPath;
    this.resourcesPath = resourcesPath;
    this.port = port;
    this.pgData = path.join(userDataPath, "postgres-data");
    this.logsDir = path.join(userDataPath, "logs");
    this.initFlag = path.join(userDataPath, ".initialized");
    this.running = false;
  }

  postgresDir() {
    return path.join(this.resourcesPath, "binaries", "postgres");
  }

  templateArchivePath() {
    return path.join(this.resourcesPath, "postgres-template.tar.gz");
  }

  bin(command) {
    return path.join(this.postgresDir(), "bin", binName(command));
  }

  isAvailable() {
    return fs.existsSync(this.bin("pg_ctl"));
  }

  processEnv() {
    const pgRoot = this.postgresDir();
    const binDir = path.join(pgRoot, "bin");
    const libDir = path.join(pgRoot, "lib");
    const env = { ...process.env, PGDATA: this.pgData };
    if (process.platform === "win32") {
      env.PATH = `${binDir};${env.PATH || ""}`;
    } else {
      const libPath = env.LD_LIBRARY_PATH
        ? `${libDir}:${env.LD_LIBRARY_PATH}`
        : libDir;
      env.LD_LIBRARY_PATH = libPath;
      env.PATH = `${binDir}:${env.PATH || ""}`;
    }
    return env;
  }

  async run(command, args) {
    await execFileAsync(this.bin(command), args, {
      env: this.processEnv(),
      maxBuffer: 10 * 1024 * 1024,
    });
  }

  runSync(command, args) {
    execFileSync(this.bin(command), args, {
      env: this.processEnv(),
      stdio: "ignore",
      maxBuffer: 10 * 1024 * 1024,
    });
  }

  async waitReady(timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        await this.run("pg_isready", [
          "-h",
          "127.0.0.1",
          "-p",
          String(this.port),
          "-U",
          POSTGRES_USER,
        ]);
        return true;
      } catch {
        await delay(250);
      }
    }
    return false;
  }

  async isReadyNow() {
    return this.waitReady(1000);
  }

  clearStalePidIfNeeded() {
    const pidFile = path.join(this.pgData, "postmaster.pid");
    if (!fs.existsSync(pidFile)) {
      return;
    }
    const optsFile = path.join(this.pgData, "postmaster.opts");
    try {
      fs.unlinkSync(pidFile);
      if (fs.existsSync(optsFile)) {
        fs.unlinkSync(optsFile);
      }
      console.warn("[postgres] Removed stale postmaster.pid before startup");
    } catch (err) {
      console.warn(
        "[postgres] Could not remove stale postmaster.pid:",
        err instanceof Error ? err.message : err,
      );
    }
  }

  async startServer() {
    fs.mkdirSync(this.logsDir, { recursive: true });
    const logFile = path.join(this.logsDir, "postgres.log");
    try {
      await this.run("pg_ctl", [
        "-D",
        this.pgData,
        "-l",
        logFile,
        "-o",
        `-p ${this.port}`,
        "-w",
        "start",
      ]);
    } catch (err) {
      // If another process already has this data directory and responds on port, reuse it.
      if (await this.isReadyNow()) {
        console.warn(
          "[postgres] Existing server detected; reusing running instance",
        );
      } else {
        throw err;
      }
    }
    this.running = true;
  }

  async materializeFromTemplate() {
    const archive = this.templateArchivePath();
    if (!fs.existsSync(archive)) {
      return false;
    }
    fs.mkdirSync(this.pgData, { recursive: true });
    await tar.extract({ file: archive, cwd: this.pgData });
    fs.chmodSync(this.pgData, 0o700);
    if (!fs.existsSync(path.join(this.pgData, "PG_VERSION"))) {
      throw new Error(
        "Extracted postgres template is invalid (missing PG_VERSION)",
      );
    }
    return true;
  }

  async startFromTemplate(onStatus) {
    onStatus?.("Setting up database…");
    const materialized = await this.materializeFromTemplate();
    if (!materialized) {
      throw new Error(
        `postgres-template.tar.gz not found: ${this.templateArchivePath()}`,
      );
    }
    await this.startServer();
    const ready = await this.waitReady(START_READY_TIMEOUT_MS);
    if (!ready) {
      throw new Error("PostgreSQL failed to start after template extract");
    }
    fs.writeFileSync(this.initFlag, new Date().toISOString(), "utf8");
    console.log("[postgres] Database ready from bundled template");
    return { embedded: true, initialized: true };
  }

  async start(onStatus) {
    if (!this.isAvailable()) {
      throw new Error(
        `Embedded PostgreSQL binaries not found: ${this.bin("pg_ctl")}`,
      );
    }

    const needsInit = !fs.existsSync(path.join(this.pgData, "PG_VERSION"));
    if (needsInit) {
      return this.startFromTemplate(onStatus);
    }

    onStatus?.("Starting postgres…");
    if (!(await this.isReadyNow())) {
      this.clearStalePidIfNeeded();
    }
    await this.startServer();
    const ready = await this.waitReady(START_READY_TIMEOUT_MS);
    if (!ready) {
      throw new Error("PostgreSQL failed to start");
    }
    console.log("[postgres] Server ready");
    return { embedded: true, initialized: false };
  }

  stop() {
    if (!this.isAvailable() || !this.running) {
      return;
    }
    if (!fs.existsSync(path.join(this.pgData, "PG_VERSION"))) {
      return;
    }
    try {
      this.runSync("pg_ctl", ["-D", this.pgData, "-m", "fast", "stop"]);
      console.log("[postgres] Server stopped");
    } catch (err) {
      console.warn(
        "[postgres] Stop failed:",
        err instanceof Error ? err.message : err,
      );
    } finally {
      this.running = false;
    }
  }
}

module.exports = { PostgresSidecar };

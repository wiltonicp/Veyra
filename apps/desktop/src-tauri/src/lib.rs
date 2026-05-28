use std::io::{BufRead, BufReader, Write};
use std::process::{Child, Command};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::Emitter;
use tauri::Manager;

#[derive(Serialize)]
struct AppBootInfo {
    platform: String,
    app_name: String,
    version: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PlaybackSource {
    item_id: String,
    title: String,
    stream_url: String,
    subtitle_tracks: Vec<NamedTrack>,
    audio_tracks: Vec<NamedTrack>,
    supports_hdr: bool,
    poster: Option<String>,
    backdrop: Option<String>,
    container: Option<String>,
    video_label: Option<String>,
    #[serde(default)]
    resume_position_ticks: i64,
    #[serde(default)]
    preferred_audio_track: Option<String>,
    #[serde(default)]
    preferred_subtitle_track: Option<String>,
}

#[derive(Deserialize)]
struct NamedTrack {
    id: String,
    label: String,
}

#[derive(Serialize, Default, Clone)]
struct PlayerState {
    playing: bool,
    current_time: f64,
    duration: f64,
    subtitle_track: Option<String>,
    audio_track: Option<String>,
    hdr_active: bool,
    backend: String,
    source_title: Option<String>,
    error: Option<String>,
}

struct PlayerRuntime {
    process: Arc<Mutex<Option<Child>>>,
    state: Mutex<PlayerState>,
    ipc_path: Mutex<Option<String>>,
    generation: Arc<Mutex<u64>>,
    last_position_secs: Arc<Mutex<f64>>,
}

impl Default for PlayerRuntime {
    fn default() -> Self {
        Self {
            process: Arc::new(Mutex::new(None)),
            state: Mutex::new(PlayerState::default()),
            ipc_path: Mutex::new(None),
            generation: Arc::new(Mutex::new(0)),
            last_position_secs: Arc::new(Mutex::new(0.0)),
        }
    }
}

#[derive(Serialize)]
struct PlayerEnvironment {
    mpv_available: bool,
    backend: String,
    detail: String,
}

fn send_mpv_ipc(ipc_path: &str, command: serde_json::Value) -> Result<(), String> {
    let mut pipe = std::fs::OpenOptions::new()
        .write(true)
        .open(ipc_path)
        .map_err(|e| format!("无法连接到 mpv IPC: {}", e))?;

    let mut payload =
        serde_json::to_string(&command).map_err(|e| format!("序列化 IPC 指令失败: {}", e))?;
    payload.push('\n');

    pipe.write_all(payload.as_bytes())
        .map_err(|e| format!("发送 IPC 指令失败: {}", e))?;

    Ok(())
}

fn request_mpv_ipc(ipc_path: &str, request_id: i64, command: serde_json::Value) -> Result<serde_json::Value, String> {
    let mut pipe = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(ipc_path)
        .map_err(|e| format!("无法连接到 mpv IPC: {}", e))?;

    let payload = serde_json::json!({
        "command": command,
        "request_id": request_id
    });

    let mut line = serde_json::to_string(&payload)
        .map_err(|e| format!("序列化 IPC 请求失败: {}", e))?;
    line.push('\n');
    pipe.write_all(line.as_bytes())
        .map_err(|e| format!("发送 IPC 请求失败: {}", e))?;

    let mut reader = BufReader::new(&mut pipe);
    for _ in 0..50 {
        let mut buf = String::new();
        match reader.read_line(&mut buf) {
            Ok(0) => break,
            Ok(_) => {
                if let Ok(value) = serde_json::from_str::<serde_json::Value>(&buf) {
                    if value.get("request_id") == Some(&serde_json::json!(request_id)) {
                        return Ok(value);
                    }
                }
            }
            Err(_) => break,
        }
    }

    Err("未收到 mpv IPC 响应。".to_string())
}

fn map_track_id_by_ff_index(ipc_path: &str, track_type: &str, ff_index: i64) -> Result<Option<i64>, String> {
    let value = request_mpv_ipc(
        ipc_path,
        201,
        serde_json::json!(["get_property", "track-list"]),
    )?;

    let tracks = value
        .get("data")
        .and_then(|data| data.as_array())
        .cloned()
        .unwrap_or_default();

    for track in tracks {
        let matches_type = track.get("type").and_then(|v| v.as_str()) == Some(track_type);
        let matches_ff = track.get("ff-index").and_then(|v| v.as_i64()) == Some(ff_index);
        if matches_type && matches_ff {
            if let Some(id) = track.get("id").and_then(|v| v.as_i64()) {
                return Ok(Some(id));
            }
        }
    }

    Ok(None)
}

fn resolve_osc_script(mpv_path: &str) -> Option<String> {
    use std::path::Path;
    let script = Path::new(mpv_path)
        .parent()
        .and_then(|p| p.parent())
        .map(|p| p.join("scripts").join("veyra_osc.lua"))
        .filter(|p| p.exists());
    script.map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn get_boot_info(app: tauri::AppHandle) -> AppBootInfo {
    AppBootInfo {
        platform: std::env::consts::OS.to_string(),
        app_name: app.package_info().name.clone(),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
fn player_load(
    app: tauri::AppHandle,
    runtime: tauri::State<PlayerRuntime>,
    source: PlaybackSource,
) -> Result<(), String> {
    let _ = (
        source.poster.clone(),
        source.backdrop.clone(),
        source.container.clone(),
        source.video_label.clone(),
        source.preferred_audio_track.clone(),
        source.preferred_subtitle_track.clone(),
    );

    if let Ok(mut process_guard) = runtime.process.lock() {
        if let Some(mut process) = process_guard.take() {
            let _ = process.kill();
        }
    }

    if let Ok(mut pos) = runtime.last_position_secs.lock() {
        *pos = (source.resume_position_ticks / 10_000_000) as f64;
    }

    let my_generation = {
        let mut generation = runtime
            .generation
            .lock()
            .map_err(|_| "generation lock failed".to_string())?;
        *generation += 1;
        *generation
    };

    let ipc_path = r"\\.\pipe\veyra-mpv".to_string();

    if let Ok(mut ipc_guard) = runtime.ipc_path.lock() {
        *ipc_guard = Some(ipc_path.clone());
    }

    let mpv_path = resolve_mpv_path(&app)?;
    let mut command = Command::new(&mpv_path);
    command
        .arg(&source.stream_url)
        .arg("--force-window=yes")
        .arg("--window-maximized=yes")
        .arg("--idle=no")
        .arg(format!("--title={}", source.title))
        .arg(format!("--input-ipc-server={}", ipc_path))
        .arg("--osc=yes")
        .arg("--osd-level=1")
        .arg("--osd-font=Segoe UI")
        .arg("--osd-font-size=24")
        .arg("--osd-color=#FFFFFFFF")
        .arg("--osd-border-size=1.5")
        .arg("--osd-border-color=#000000CC")
        .arg("--osd-shadow-offset=1")
        .arg("--hwdec=auto-safe")
        .arg("--cache=yes")
        .arg("--demuxer-max-bytes=50MiB")
        .arg("--term-osd=no")
        .arg("--no-terminal")
        .arg("--keep-open=no")
        .arg("--cursor-autohide=1000")
        .arg("--script-opts=osc-layout=bottombar,osc-hidetimeout=2000,osc-minmousemove=3,osc-scalewindowed=1,osc-boxalpha=180,osc-seekbarstyle=bar,osc-timetotal=yes");

    let resume_secs = source.resume_position_ticks / 10_000_000;
    if resume_secs > 5 {
        command.arg(format!("--start={}", resume_secs));
    }

    command.arg("--sid=no");

    if let Some(script) = resolve_osc_script(&mpv_path) {
        command.arg(format!("--script={}", script));
    }

    let state_snapshot = PlayerState {
        playing: true,
        current_time: 0.0,
        duration: 0.0,
        subtitle_track: source.subtitle_tracks.first().map(|track| track.label.clone()),
        audio_track: source.audio_tracks.first().map(|track| track.label.clone()),
        hdr_active: source.supports_hdr,
        backend: "mpv".to_string(),
        source_title: Some(source.title.clone()),
        error: None,
    };

    match command.spawn() {
        Ok(child) => {
            if let Ok(mut process_guard) = runtime.process.lock() {
                *process_guard = Some(child);
            }
            if let Ok(mut state) = runtime.state.lock() {
                *state = state_snapshot.clone();
            }
        }
        Err(err) => {
            if let Ok(mut state) = runtime.state.lock() {
                *state = PlayerState {
                    playing: false,
                    error: Some(format!("mpv 启动失败: {}", err)),
                    ..state_snapshot.clone()
                };
            }
            app.emit("player://state", &*runtime.state.lock().unwrap())
                .map_err(|e| e.to_string())?;
            return Err(format!("mpv 启动失败: {}", err));
        }
    }

    app.emit("player://state", &state_snapshot)
        .map_err(|e| e.to_string())?;

    let app_mon = app.clone();
    let item_id_mon = source.item_id.clone();
    let preferred_audio = source.preferred_audio_track.clone();
    let preferred_subtitle = source.preferred_subtitle_track.clone();
    let gen_arc = runtime.generation.clone();
    let process_arc = runtime.process.clone();
    let last_pos_arc = runtime.last_position_secs.clone();
    let ipc_path_mon = ipc_path.clone();

    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(3));

        if let Some(audio_track) = preferred_audio.clone() {
            if let Ok(ff_index) = audio_track.parse::<i64>() {
                if let Ok(Some(aid)) = map_track_id_by_ff_index(&ipc_path_mon, "audio", ff_index) {
                    let _ = send_mpv_ipc(
                        &ipc_path_mon,
                        serde_json::json!({"command": ["set_property", "aid", aid]}),
                    );
                }
            }
        }

        match preferred_subtitle.clone() {
            Some(track) if !track.is_empty() => {
                if let Ok(ff_index) = track.parse::<i64>() {
                    if let Ok(Some(sid)) = map_track_id_by_ff_index(&ipc_path_mon, "sub", ff_index) {
                        let _ = send_mpv_ipc(
                            &ipc_path_mon,
                            serde_json::json!({"command": ["set_property", "sid", sid]}),
                        );
                    }
                }
            }
            _ => {
                let _ = send_mpv_ipc(
                    &ipc_path_mon,
                    serde_json::json!({"command": ["set_property", "sid", "no"]}),
                );
            }
        }
        let mut poll_ticks: u32 = 0;

        loop {
            if let Ok(generation) = gen_arc.lock() {
                if *generation != my_generation {
                    return;
                }
            }

            let exited = {
                if let Ok(mut guard) = process_arc.lock() {
                    if let Some(child) = guard.as_mut() {
                        matches!(child.try_wait(), Ok(Some(_)))
                    } else {
                        true
                    }
                } else {
                    false
                }
            };

            if exited {
                break;
            }

            poll_ticks += 1;
            if poll_ticks % 3 == 0 {
                if let Ok(pipe) = std::fs::OpenOptions::new()
                    .read(true)
                    .write(true)
                    .open(&ipc_path_mon)
                {
                    let mut write_pipe = pipe;
                    let cmd = b"{\"command\":[\"get_property\",\"time-pos\"],\"request_id\":99}\n";
                    if write_pipe.write_all(cmd).is_ok() {
                        let mut reader = BufReader::new(&mut write_pipe);
                        for _ in 0..10 {
                            let mut line = String::new();
                            match reader.read_line(&mut line) {
                                Ok(0) | Err(_) => break,
                                Ok(_) => {
                                    if let Ok(value) = serde_json::from_str::<serde_json::Value>(&line) {
                                        if value.get("request_id") == Some(&serde_json::json!(99)) {
                                            if let Some(secs) = value["data"].as_f64() {
                                                if let Ok(mut pos) = last_pos_arc.lock() {
                                                    *pos = secs;
                                                }
                                            }
                                            break;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            std::thread::sleep(std::time::Duration::from_secs(2));
        }

        let position_secs = last_pos_arc.lock().map(|pos| *pos).unwrap_or(0.0);
        let position_ticks = (position_secs * 10_000_000.0).round() as i64;

        let _ = app_mon.emit(
            "player://stopped",
            serde_json::json!({
                "itemId": item_id_mon,
                "positionSecs": position_secs,
                "positionTicks": position_ticks
            }),
        );
    });

    Ok(())
}

#[tauri::command]
fn player_environment() -> PlayerEnvironment {
    match resolve_mpv_sidecar_path() {
        Some(path) => match Command::new(path).arg("--version").output() {
            Ok(output) => PlayerEnvironment {
                mpv_available: output.status.success(),
                backend: "mpv".to_string(),
                detail: "已检测到项目内置 mpv。".to_string(),
            },
            Err(err) => PlayerEnvironment {
                mpv_available: false,
                backend: "mpv".to_string(),
                detail: format!("内置 mpv 启动失败: {}", err),
            },
        },
        None => PlayerEnvironment {
            mpv_available: false,
            backend: "mpv".to_string(),
            detail: "未找到项目内置 mpv。".to_string(),
        },
    }
}

fn resolve_mpv_path(app: &tauri::AppHandle) -> Result<String, String> {
    if let Some(path) = resolve_mpv_sidecar_path() {
        return Ok(path);
    }

    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|err| format!("无法解析资源目录: {}", err))?;
    
    // 1. Try standard bundled path
    let bundled = resource_dir.join("tools").join("mpv").join("dist").join("mpv.exe");
    if bundled.exists() {
        return Ok(bundled.to_string_lossy().to_string());
    }

    // 2. Try Tauri v2 nested resource path with relative parent directory mapping
    let bundled_v2 = resource_dir
        .join("_up_")
        .join("_up_")
        .join("_up_")
        .join("tools")
        .join("mpv")
        .join("dist")
        .join("mpv.exe");
    if bundled_v2.exists() {
        return Ok(bundled_v2.to_string_lossy().to_string());
    }

    Err("未找到项目内置 mpv。".to_string())
}

fn resolve_mpv_sidecar_path() -> Option<String> {
    let mut candidates = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("tools").join("mpv").join("dist").join("mpv.exe"));
        candidates.push(cwd.join("..").join("..").join("..").join("tools").join("mpv").join("dist").join("mpv.exe"));
        candidates.push(cwd.join("..").join("..").join("tools").join("mpv").join("dist").join("mpv.exe"));
        candidates.push(
            cwd.join("_up_")
                .join("_up_")
                .join("_up_")
                .join("tools")
                .join("mpv")
                .join("dist")
                .join("mpv.exe"),
        );
    }

    candidates
        .into_iter()
        .find(|candidate| candidate.exists())
        .map(|candidate| candidate.to_string_lossy().to_string())
}

#[tauri::command]
fn player_play(runtime: tauri::State<PlayerRuntime>) -> Result<(), String> {
    let ipc = runtime
        .ipc_path
        .lock()
        .map_err(|_| "ipc lock failed".to_string())?
        .clone();

    if let Some(path) = ipc {
        let _ = send_mpv_ipc(&path, serde_json::json!({"command": ["set_property", "pause", false]}));
    }
    if let Ok(mut state) = runtime.state.lock() {
        state.playing = true;
    }
    Ok(())
}

#[tauri::command]
fn player_pause(runtime: tauri::State<PlayerRuntime>) -> Result<(), String> {
    let ipc = runtime
        .ipc_path
        .lock()
        .map_err(|_| "ipc lock failed".to_string())?
        .clone();

    if let Some(path) = ipc {
        let _ = send_mpv_ipc(&path, serde_json::json!({"command": ["set_property", "pause", true]}));
    }
    if let Ok(mut state) = runtime.state.lock() {
        state.playing = false;
    }
    Ok(())
}

#[tauri::command]
fn player_seek(runtime: tauri::State<PlayerRuntime>, seconds: f64) -> Result<(), String> {
    let ipc = runtime
        .ipc_path
        .lock()
        .map_err(|_| "ipc lock failed".to_string())?
        .clone();

    if let Some(path) = ipc {
        let _ = send_mpv_ipc(
            &path,
            serde_json::json!({"command": ["set_property", "playback-time", seconds]}),
        );
    }
    Ok(())
}

#[tauri::command]
fn player_stop(runtime: tauri::State<PlayerRuntime>) -> Result<(), String> {
    if let Ok(mut process) = runtime.process.lock() {
        if let Some(mut child) = process.take() {
            let _ = child.kill();
        }
    }
    if let Ok(mut ipc) = runtime.ipc_path.lock() {
        *ipc = None;
    }
    if let Ok(mut state) = runtime.state.lock() {
        state.playing = false;
    }
    Ok(())
}

#[tauri::command]
fn player_get_state(runtime: tauri::State<PlayerRuntime>) -> Result<PlayerState, String> {
    let state = runtime
        .state
        .lock()
        .map_err(|_| "state lock failed".to_string())?;
    Ok(state.clone())
}

#[tauri::command]
fn player_set_audio_track(runtime: tauri::State<PlayerRuntime>, track_id: String) -> Result<(), String> {
    let ipc = runtime
        .ipc_path
        .lock()
        .map_err(|_| "ipc lock failed".to_string())?
        .clone();

    if let Some(path) = ipc {
        if let Ok(ff_index) = track_id.parse::<i64>() {
            if let Some(aid) = map_track_id_by_ff_index(&path, "audio", ff_index)? {
                send_mpv_ipc(&path, serde_json::json!({"command": ["set_property", "aid", aid]}))?;
                if let Ok(mut state) = runtime.state.lock() {
                    state.audio_track = Some(track_id);
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn player_set_subtitle_track(runtime: tauri::State<PlayerRuntime>, track_id: String) -> Result<(), String> {
    let ipc = runtime
        .ipc_path
        .lock()
        .map_err(|_| "ipc lock failed".to_string())?
        .clone();

    if let Some(path) = ipc {
        let sid: serde_json::Value = if track_id == "no" {
            serde_json::Value::String("no".to_string())
        } else {
            match track_id.parse::<i64>() {
                Ok(ff_index) => {
                    if let Some(mapped_sid) = map_track_id_by_ff_index(&path, "sub", ff_index)? {
                        serde_json::Value::Number(mapped_sid.into())
                    } else {
                        serde_json::Value::String("no".to_string())
                    }
                }
                Err(_) => serde_json::Value::String("no".to_string()),
            }
        };
        send_mpv_ipc(&path, serde_json::json!({"command": ["set_property", "sid", sid]}))?;
        if let Ok(mut state) = runtime.state.lock() {
            state.subtitle_track = if track_id == "no" { None } else { Some(track_id) };
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PlayerRuntime::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_boot_info,
            player_environment,
            player_load,
            player_play,
            player_pause,
            player_seek,
            player_stop,
            player_get_state,
            player_set_audio_track,
            player_set_subtitle_track,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

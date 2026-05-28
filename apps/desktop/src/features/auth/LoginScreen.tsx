import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { EmbyServerConfig } from "@veyra/types";
import { useSessionStore } from "@veyra/state";
import { embyClient } from "@veyra/emby-client";
import { storageKeys, writeStorage } from "@/lib/storage";

const defaultConfig: EmbyServerConfig = {
  serverUrl: "http://127.0.0.1:8096",
  username: "",
  password: "",
};

export function LoginScreen() {
  const navigate = useNavigate();
  const setConfig = useSessionStore((state) => state.setConfig);
  const setSession = useSessionStore((state) => state.setSession);
  const [form, setForm] = useState<EmbyServerConfig>(defaultConfig);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const session = await embyClient.login(form);
      setConfig(form);
      setSession(session);
      writeStorage(storageKeys.config, form);
      writeStorage(storageKeys.session, session);
      navigate("/");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-layout">
      <section className="login-card">
        <div className="login-eyebrow">连接服务器</div>
        <h1>把你的 Emby 媒体库带入 Veyra</h1>
        <p>
          先连接你现有的 Emby 服务器。前期我们会直接复用它的海报、背景图和元数据，
          后续再逐步演进为更完整的自定义展示层。
        </p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            服务器地址
            <input
              value={form.serverUrl}
              onChange={(event) =>
                setForm((current) => ({ ...current, serverUrl: event.target.value }))
              }
              placeholder="http://192.168.1.10:8096"
            />
          </label>
          <label>
            Username
            <input
              value={form.username}
              onChange={(event) =>
                setForm((current) => ({ ...current, username: event.target.value }))
              }
              placeholder="Emby 用户名"
            />
          </label>
          <label>
            密码
            <input
              type="password"
              value={form.password}
              onChange={(event) =>
                setForm((current) => ({ ...current, password: event.target.value }))
              }
              placeholder="密码"
            />
          </label>
          {error ? <div className="login-error">{error}</div> : null}
          <button className="primary-button login-submit" disabled={loading} type="submit">
            {loading ? "连接中..." : "连接"}
          </button>
        </form>
      </section>
    </main>
  );
}
